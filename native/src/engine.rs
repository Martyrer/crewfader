//! Applies the balance to every app that plays sound.
//!
//! Each Windows audio session has two independent volume controls that multiply:
//! the slider shown in the Volume Mixer (`ISimpleAudioVolume`) and a per-channel
//! volume (`IChannelAudioVolume`). Only the second one is used here, so the levels
//! people set themselves are never touched and nothing has to be remembered or
//! put back by guesswork: 1.0 always means "as the user left it". Windows does save the
//! hidden volume when an app closes, which `saved_volume` corrects.

use std::{
    collections::{HashMap, HashSet},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
        mpsc::{Receiver, RecvTimeoutError, Sender, SyncSender},
    },
    thread::JoinHandle,
    time::{Duration, Instant},
};

use windows::{
    Win32::{
        Foundation::{CloseHandle, PROPERTYKEY, S_OK},
        Media::Audio::*,
        Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW},
        System::{
            Com::{
                CLSCTX_ALL, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx, CoTaskMemFree,
                CoUninitialize,
            },
            Threading::{
                OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
                QueryFullProcessImageNameW,
            },
        },
    },
    core::{HSTRING, Interface, PCWSTR, PWSTR, Ref, Result, implement},
};

use crate::{
    rules::{self, Levels, Rules, SYSTEM_SOUNDS, UNNAMED},
    saved_volume,
};

/// Notifications cover new apps and devices. The rescan is a safety net for apps
/// that reset their own volume and for an audio service restart.
const RESCAN_INTERVAL: Duration = Duration::from_secs(3);

pub enum Command {
    Rules(Rules),
    Levels(Levels),
    Rescan,
    Stop,
}

#[derive(Clone, PartialEq)]
pub struct App {
    pub id: String,
    pub name: String,
}

/// What the plugin can ask about at any time.
#[derive(Default)]
pub struct Status {
    pub apps: Mutex<Vec<App>>,
    /// Whether the last scan could read the audio devices.
    pub is_working: AtomicBool,
}

struct Device {
    manager: IAudioSessionManager2,
    notification: IAudioSessionNotification,
}

impl Drop for Device {
    fn drop(&mut self) {
        let _ = unsafe { self.manager.UnregisterSessionNotification(&self.notification) };
    }
}

struct Session {
    volume: IChannelAudioVolume,
    app: App,
    /// The name Windows saves this app's volume under.
    saved_name: String,
    lowered: bool,
}

struct Engine {
    enumerator: IMMDeviceEnumerator,
    device_notification: IMMNotificationClient,
    sender: Sender<Command>,
    devices: HashMap<String, Device>,
    sessions: HashMap<String, Session>,
    /// Saved names of every app lowered so far. Some may be closed by the time this stops, or play
    /// on another device, and Windows can keep a lowered volume for them.
    lowered_apps: HashSet<String>,
    /// Read in the background, so that stopping is fast.
    saved_owners: Option<JoinHandle<saved_volume::Owners>>,
    rules: Rules,
    /// Unknown until the plugin has loaded its settings. Nothing is changed before that.
    levels: Option<Levels>,
    status: Arc<Status>,
    last_error: Option<String>,
}

/// Runs until it is told to stop, then gives every app its own level back and returns whether that
/// worked. `ready` hears once whether Windows audio could be opened.
pub fn run(
    sender: Sender<Command>,
    receiver: Receiver<Command>,
    status: Arc<Status>,
    ready: SyncSender<std::result::Result<(), String>>,
    on_error: impl Fn(String),
) -> std::result::Result<(), String> {
    if let Err(error) = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }.ok() {
        let _ = ready.send(Err(format!("Could not start COM: {error}")));
        return Ok(());
    }
    let result = match Engine::new(sender, status) {
        Ok(mut engine) => {
            engine.rescan(&on_error);
            let _ = ready.send(Ok(()));
            engine.run(&receiver, on_error)
        }
        Err(error) => {
            let _ = ready.send(Err(format!("Could not open Windows audio: {error}")));
            Ok(())
        }
    };
    unsafe { CoUninitialize() };
    result
}

impl Engine {
    fn new(sender: Sender<Command>, status: Arc<Status>) -> Result<Self> {
        let enumerator: IMMDeviceEnumerator =
            unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)? };
        let device_notification: IMMNotificationClient = DeviceEvents(sender.clone()).into();
        unsafe { enumerator.RegisterEndpointNotificationCallback(&device_notification)? };
        Ok(Self {
            enumerator,
            device_notification,
            sender,
            devices: HashMap::new(),
            sessions: HashMap::new(),
            lowered_apps: HashSet::new(),
            saved_owners: Some(std::thread::spawn(saved_volume::owners)),
            rules: Rules::default(),
            levels: None,
            status,
            last_error: None,
        })
    }

    fn run(
        &mut self,
        receiver: &Receiver<Command>,
        on_error: impl Fn(String),
    ) -> std::result::Result<(), String> {
        let mut next_scan = Instant::now() + RESCAN_INTERVAL;
        loop {
            let first = match receiver.recv_timeout(next_scan - Instant::now()) {
                Ok(command) => Some(command),
                Err(RecvTimeoutError::Timeout) => None,
                Err(RecvTimeoutError::Disconnected) => break,
            };

            // A burst (a fast turn, a device with many apps) is applied once.
            let mut rescan = Instant::now() >= next_scan;
            let mut stop = false;
            for command in first.into_iter().chain(receiver.try_iter()) {
                match command {
                    Command::Rules(rules) => self.rules = rules,
                    Command::Levels(levels) => self.levels = Some(levels),
                    Command::Rescan => rescan = true,
                    Command::Stop => stop = true,
                }
            }
            if stop {
                break;
            }

            if rescan {
                self.rescan(&on_error);
                next_scan = Instant::now() + RESCAN_INTERVAL;
            }
            self.apply();
        }
        self.restore().map_err(|error| error.to_string())
    }

    /// Reports a problem once, not on every scan while it lasts.
    fn rescan(&mut self, on_error: &impl Fn(String)) {
        let error = self.scan().err().map(|error| error.to_string());
        self.status.is_working.store(error.is_none(), Ordering::Relaxed);
        if error != self.last_error {
            if let Some(error) = &error {
                on_error(format!("Could not read audio devices: {error}"));
            }
            self.last_error = error;
        }
    }

    fn scan(&mut self) -> Result<()> {
        let mut device_ids = HashSet::new();
        let mut session_ids = HashSet::new();
        let mut failure = None;
        let devices = unsafe { self.enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)? };

        for index in 0..unsafe { devices.GetCount()? } {
            // A device can vanish mid-scan. Its notification triggers another scan.
            let device = unsafe { devices.Item(index) };
            let device =
                device.and_then(|device| Ok((take_string(unsafe { device.GetId()? }), device)));
            let (id, device) = match device {
                Ok(found) => found,
                Err(error) => {
                    failure = Some(error);
                    continue;
                }
            };
            match self.scan_device(&id, &device, &mut session_ids) {
                Ok(()) => {
                    device_ids.insert(id);
                }
                Err(error) => {
                    self.devices.remove(&id);
                    failure = Some(error);
                }
            }
        }

        self.devices.retain(|id, _| device_ids.contains(id));
        self.sessions.retain(|id, _| session_ids.contains(id));
        self.publish_apps();
        // One broken device is no reason to complain while others work.
        match failure {
            Some(error) if self.devices.is_empty() => Err(error),
            _ => Ok(()),
        }
    }

    fn scan_device(
        &mut self,
        id: &str,
        device: &IMMDevice,
        seen: &mut HashSet<String>,
    ) -> Result<()> {
        if !self.devices.contains_key(id) {
            let manager: IAudioSessionManager2 = unsafe { device.Activate(CLSCTX_ALL, None)? };
            let notification: IAudioSessionNotification = SessionEvents(self.sender.clone()).into();
            unsafe { manager.RegisterSessionNotification(&notification)? };
            self.devices.insert(id.to_owned(), Device { manager, notification });
        }
        let sessions = unsafe { self.devices[id].manager.GetSessionEnumerator()? };

        for index in 0..unsafe { sessions.GetCount()? } {
            let Ok(control) = (unsafe { sessions.GetSession(index) }) else { continue };
            let Ok(control) = control.cast::<IAudioSessionControl2>() else { continue };
            if unsafe { control.GetState() } == Ok(AudioSessionStateExpired) {
                continue;
            }
            let Ok(session_id) = unsafe { control.GetSessionInstanceIdentifier() }.map(take_string)
            else {
                continue;
            };
            if !self.sessions.contains_key(&session_id) {
                let Ok(volume) = control.cast::<IChannelAudioVolume>() else { continue };
                let name = unsafe { control.GetSessionIdentifier() }.map(take_string);
                let Ok(name) = name else { continue };
                let Some(saved_name) = saved_volume::app_part(&name) else { continue };
                let saved_name = saved_name.to_owned();
                let app = identify(&control);
                // An app lowered earlier opens again at the lowered volume that Windows saved.
                let lowered = self.lowered_apps.contains(&saved_name);
                let session = Session { volume, app, saved_name, lowered };
                self.sessions.insert(session_id.clone(), session);
            }
            seen.insert(session_id);
        }
        Ok(())
    }

    fn apply(&mut self) {
        let Some(levels) = self.levels else { return };
        for session in self.sessions.values_mut() {
            let Some(level) = self.rules.level(&session.app.id, levels, session.lowered) else {
                continue;
            };
            // Errors mean the app just closed. The next scan drops it.
            if set_volume(&session.volume, level).is_ok() {
                session.lowered = level < 1.0;
                if session.lowered {
                    self.lowered_apps.insert(session.saved_name.clone());
                }
            }
        }
    }

    /// Tries everything, and returns the first problem.
    fn restore(&mut self) -> Result<()> {
        let _ = unsafe {
            self.enumerator.UnregisterEndpointNotificationCallback(&self.device_notification)
        };
        // First the known sessions, since the scan forgets those on a device it cannot read. Errors
        // are fine here: the app may just have closed.
        self.reset_lowered().ok();
        // Then those that opened since the last scan.
        let mut result = self.scan();
        result = result.and(self.reset_lowered());
        if !self.lowered_apps.is_empty() {
            let owners = self.saved_owners.take().and_then(|thread| thread.join().ok());
            let is_lowered = |app: &str| self.lowered_apps.contains(app);
            result = result.and(saved_volume::restore(&owners.unwrap_or_default(), is_lowered));
        }
        result
    }

    fn reset_lowered(&self) -> Result<()> {
        let lowered = self.sessions.values().filter(|session| session.lowered);
        lowered.map(|session| set_volume(&session.volume, 1.0)).fold(Ok(()), Result::and)
    }

    fn publish_apps(&self) {
        let mut apps: Vec<App> = Vec::new();
        for session in self.sessions.values().filter(|session| rules::is_choice(&session.app.id)) {
            if !apps.iter().any(|app| app.id == session.app.id) {
                apps.push(session.app.clone());
            }
        }
        if let Ok(mut published) = self.status.apps.lock() {
            *published = apps;
        }
    }
}

fn set_volume(volume: &IChannelAudioVolume, level: f32) -> Result<()> {
    let count = unsafe { volume.GetChannelCount()? } as usize;
    let mut current = vec![0.0; count];
    unsafe { volume.GetAllVolumes(&mut current)? };
    // Well below the quietest level in use, 0.0004, so muting is always applied.
    if current.iter().all(|value| (value - level).abs() < 0.00001) {
        return Ok(());
    }
    current.fill(level);
    unsafe { volume.SetAllVolumes(&current, std::ptr::null()) }
}

fn identify(control: &IAudioSessionControl2) -> App {
    if unsafe { control.IsSystemSoundsSession() } == S_OK {
        return App { id: SYSTEM_SOUNDS.into(), name: "Windows system sounds".into() };
    }
    let pid = unsafe { control.GetProcessId() }.unwrap_or(0);
    let Some(path) = process_path(pid) else {
        // Some protected games hide their path. They still follow the content side.
        return App { id: format!("{UNNAMED}{pid}"), name: "Unknown app".into() };
    };
    let file = path.rsplit('\\').next().unwrap_or(&path);
    let name = file_description(&path)
        .unwrap_or_else(|| file.trim_end_matches(".exe").trim_end_matches(".EXE").to_owned());
    App { id: file.to_lowercase(), name }
}

fn process_path(pid: u32) -> Option<String> {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buffer = [0u16; 1024];
        let mut length = buffer.len() as u32;
        let result = QueryFullProcessImageNameW(
            process,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut length,
        );
        let _ = CloseHandle(process);
        result.ok()?;
        Some(String::from_utf16_lossy(&buffer[..length as usize]))
    }
}

/// The product-facing name stored in the executable, such as "Google Chrome".
fn file_description(path: &str) -> Option<String> {
    unsafe {
        let path = HSTRING::from(path);
        let size = GetFileVersionInfoSizeW(&path, None);
        if size == 0 {
            return None;
        }
        let mut data = vec![0u8; size as usize];
        GetFileVersionInfoW(&path, None, size, data.as_mut_ptr().cast()).ok()?;

        let query = |key: &str| {
            let mut value = std::ptr::null_mut();
            let mut length = 0;
            VerQueryValueW(data.as_ptr().cast(), &HSTRING::from(key), &mut value, &mut length)
                .as_bool()
                .then_some((value, length as usize))
                .filter(|(value, length)| !value.is_null() && *length > 0)
        };
        let (translation, length) = query("\\VarFileInfo\\Translation")?;
        if length < 4 {
            return None;
        }
        let translation = translation.cast::<u16>();
        let key = format!(
            "\\StringFileInfo\\{:04x}{:04x}\\FileDescription",
            translation.read_unaligned(),
            translation.add(1).read_unaligned()
        );
        let (text, length) = query(&key)?;
        let text = text.cast::<u16>();
        let available = data.as_ptr_range().end.offset_from(text.cast()) / 2;
        let text: Vec<u16> = (0..length.min(available as usize))
            .map(|index| text.add(index).read_unaligned())
            .take_while(|unit| *unit != 0)
            .collect();
        let text = String::from_utf16_lossy(&text);
        let text = text.trim();
        (!text.is_empty()).then(|| text.to_owned())
    }
}

/// Copies and frees a string that Windows allocated.
fn take_string(value: PWSTR) -> String {
    unsafe {
        let text = String::from_utf16_lossy(value.as_wide());
        CoTaskMemFree(Some(value.as_ptr().cast()));
        text
    }
}

#[implement(IAudioSessionNotification)]
struct SessionEvents(Sender<Command>);

impl IAudioSessionNotification_Impl for SessionEvents_Impl {
    fn OnSessionCreated(&self, _: Ref<IAudioSessionControl>) -> Result<()> {
        let _ = self.0.send(Command::Rescan);
        Ok(())
    }
}

#[implement(IMMNotificationClient)]
struct DeviceEvents(Sender<Command>);

impl IMMNotificationClient_Impl for DeviceEvents_Impl {
    fn OnDeviceStateChanged(&self, _: &PCWSTR, _: DEVICE_STATE) -> Result<()> {
        let _ = self.0.send(Command::Rescan);
        Ok(())
    }
    fn OnDeviceAdded(&self, _: &PCWSTR) -> Result<()> {
        let _ = self.0.send(Command::Rescan);
        Ok(())
    }
    fn OnDeviceRemoved(&self, _: &PCWSTR) -> Result<()> {
        let _ = self.0.send(Command::Rescan);
        Ok(())
    }
    fn OnDefaultDeviceChanged(&self, _: EDataFlow, _: ERole, _: &PCWSTR) -> Result<()> {
        Ok(())
    }
    fn OnPropertyValueChanged(&self, _: &PCWSTR, _: &PROPERTYKEY) -> Result<()> {
        Ok(())
    }
}
