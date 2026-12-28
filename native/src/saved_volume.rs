//! Corrects the volume that Windows saved for apps that closed while lowered.
//!
//! Windows saves a session's hidden volume when the app closes and uses it again the next time,
//! also after a restart. A closed app has no session left to reset, so the saved copy is the only
//! thing that can be put back. Its location and layout are undocumented: anything that does not
//! look exactly as expected is left as it is.

use std::collections::HashMap;

use windows::Win32::Foundation::ERROR_FILE_NOT_FOUND;
use windows_registry::{CURRENT_USER, Key, Result, Type};

const SESSIONS: &str =
    r"Software\Microsoft\Internet Explorer\LowRegistry\Audio\PolicyConfig\PropertyStore";
const VOLUMES: &str = "{219ED5A0-9CBF-4F3A-B927-37C9E5C5F14F}";
const CHANNELS: &str = "4";

/// The start of a serialized float array: its type, and where the numbers begin.
const HEADER: usize = 24;
const FLOAT_ARRAY: [u8; 2] = [0x04, 0x20];

/// The part of a session's name that identifies the app, without the device it plays on.
pub fn app_part(session: &str) -> Option<&str> {
    session.split_once('|').map(|(_, app)| app)
}

/// Which app each saved entry belongs to, by the entry's key.
pub type Owners = HashMap<String, String>;

/// Reads the owner of every entry. Some PCs have thousands, and Stream Deck kills a plugin that takes
/// about 0.3 s to stop, so this has to be done before that. Entries it misses are read by `restore`.
pub fn owners() -> Owners {
    let read = || -> Result<Owners> {
        let sessions = CURRENT_USER.open(SESSIONS)?;
        let entries = sessions.keys()?;
        Ok(entries.filter_map(|key| Some((key.clone(), owner(&sessions, &key).ok()??))).collect())
    };
    read().unwrap_or_default()
}

fn owner(sessions: &Key, key: &str) -> Result<Option<String>> {
    let name = existing(sessions.open(key).and_then(|session| session.get_string("")))?;
    Ok(name.as_deref().and_then(app_part).map(str::to_owned))
}

/// Sets the saved hidden volume of these apps back to full, on every device. Nothing but a running
/// plugin should lower it, so this is right for devices that are unplugged or were used earlier too.
/// Tries every entry, and returns the first problem.
pub fn restore(owners: &Owners, is_lowered_app: impl Fn(&str) -> bool) -> Result<()> {
    let mut result = Ok(());
    let sessions = CURRENT_USER.open(SESSIONS)?;
    for key in sessions.keys()? {
        let app = match owners.get(&key) {
            Some(app) => Ok(Some(app.clone())),
            None => owner(&sessions, &key),
        };
        let restored = app.and_then(|app| match app {
            Some(app) if is_lowered_app(&app) => {
                restore_entry(&format!(r"{SESSIONS}\{key}\{VOLUMES}"))
            }
            _ => Ok(()),
        });
        result = result.and(restored);
    }
    result
}

/// Turns a missing key or value into nothing. Windows does not save every part for every app.
fn existing<T>(read: Result<T>) -> Result<Option<T>> {
    match read {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.code() == ERROR_FILE_NOT_FOUND.to_hresult() => Ok(None),
        Err(error) => Err(error),
    }
}

fn restore_entry(path: &str) -> Result<()> {
    let volume = CURRENT_USER.open(path).and_then(|entry| entry.get_value(CHANNELS));
    let Some(saved) = existing(volume)? else { return Ok(()) };
    if saved.ty() == Type::Bytes
        && let Some(full) = with_full_volume(&saved)
    {
        let entry = CURRENT_USER.options().read().write().open(path)?;
        entry.set_bytes(CHANNELS, Type::Bytes, &full)?;
    }
    Ok(())
}

/// Returns the saved value with every channel at 1.0, or nothing if it is already full
/// or looks unknown.
fn with_full_volume(saved: &[u8]) -> Option<Vec<u8>> {
    let (header, channels) = saved.split_at_checked(HEADER)?;
    let (floats, rest) = channels.as_chunks::<4>();
    let known = header.starts_with(&FLOAT_ARRAY)
        && header[8..16] == (HEADER as u64).to_le_bytes()
        && rest.is_empty()
        && floats.iter().all(|bytes| (0.0..=1.0).contains(&f32::from_le_bytes(*bytes)));
    let lowered = floats.iter().any(|bytes| f32::from_le_bytes(*bytes) < 1.0);
    (known && lowered).then(|| [header, &1f32.to_le_bytes().repeat(floats.len())].concat())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn saved(channels: &[f32]) -> Vec<u8> {
        let mut bytes = vec![0; HEADER];
        bytes[..2].copy_from_slice(&FLOAT_ARRAY);
        bytes[8] = HEADER as u8;
        bytes.extend(channels.iter().flat_map(|level| level.to_le_bytes()));
        bytes
    }

    #[test]
    fn lowered_channels_go_back_to_full() {
        assert_eq!(with_full_volume(&saved(&[0.0])), Some(saved(&[1.0])));
        assert_eq!(with_full_volume(&saved(&[1.0, 0.25])), Some(saved(&[1.0, 1.0])));
    }

    #[test]
    fn full_and_unknown_values_are_left_alone() {
        let changed = |index: usize, value: u8| {
            let mut bytes = saved(&[0.5]);
            bytes[index] = value;
            bytes
        };
        for (case, bytes) in [
            ("already full", saved(&[1.0, 1.0])),
            ("not a volume", saved(&[0.5, 7.0])),
            ("cut off in a channel", saved(&[0.5, 0.5])[..30].to_vec()),
            ("cut off in the header", vec![4, 32]),
            ("another type", changed(0, 11)),
            ("numbers in another place", changed(8, 32)),
        ] {
            assert_eq!(with_full_volume(&bytes), None, "{case}");
        }
    }

    #[test]
    fn an_app_is_the_same_on_every_device() {
        let app = r"\Device\HarddiskVolume3\game.exe%b{0}";
        assert_eq!(app_part(&format!("{{2}}.headset|{app}")), Some(app));
        assert_eq!(app_part("no separator"), None);
    }
}
