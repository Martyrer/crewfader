#![cfg(windows)]

mod engine;
mod rules;
mod saved_volume;

use std::{
    sync::{
        Arc,
        atomic::Ordering,
        mpsc::{Sender, channel, sync_channel},
    },
    thread::JoinHandle,
};

use napi::{bindgen_prelude::Function, threadsafe_function::ThreadsafeFunctionCallMode};
use napi_derive::napi;

use engine::{Command, Status};
use rules::{Levels, Rules};

#[napi(object)]
pub struct AudioApp {
    pub id: String,
    pub name: String,
}

/// Balances app volumes on a background thread until it is closed.
#[napi]
pub struct AudioEngine {
    sender: Sender<Command>,
    thread: Option<JoinHandle<Result<(), String>>>,
    status: Arc<Status>,
}

#[napi]
impl AudioEngine {
    /// Fails if Windows audio cannot be opened. `on_error` hears about later problems.
    #[napi(constructor)]
    pub fn new(on_error: Function<String, ()>) -> napi::Result<Self> {
        let on_error = on_error.build_threadsafe_function().weak::<true>().build()?;
        let (sender, receiver) = channel();
        let (ready, is_ready) = sync_channel(1);
        let status = Arc::<Status>::default();
        let thread = std::thread::Builder::new().name("voice-balance-audio".into()).spawn({
            let (sender, status) = (sender.clone(), status.clone());
            move || {
                engine::run(sender, receiver, status, ready, |message| {
                    let _: napi::Status =
                        on_error.call(message, ThreadsafeFunctionCallMode::NonBlocking);
                })
            }
        })?;
        is_ready
            .recv()
            .unwrap_or_else(|_| Err("The audio thread stopped.".into()))
            .map_err(napi::Error::from_reason)?;
        Ok(Self { sender, thread: Some(thread), status })
    }

    /// Chooses which apps are friends and which are left alone. The rest are content.
    #[napi]
    pub fn set_rules(&self, friends: Vec<String>, left_alone: Vec<String>) {
        let _ = self.sender.send(Command::Rules(Rules::new(friends, left_alone)));
    }

    /// Scales both sides, from 0 (silent) to 1 (the level the user set).
    #[napi]
    pub fn set_levels(&self, friends: f64, content: f64) {
        let level = |value: f64| if value.is_finite() { value.clamp(0.0, 1.0) as f32 } else { 1.0 };
        let levels = Levels { friends: level(friends), content: level(content) };
        let _ = self.sender.send(Command::Levels(levels));
    }

    /// Apps that currently have sound, as of the last scan.
    #[napi]
    pub fn apps(&self) -> Vec<AudioApp> {
        let apps = self.status.apps.lock().map(|apps| apps.clone()).unwrap_or_default();
        apps.into_iter().map(|app| AudioApp { id: app.id, name: app.name }).collect()
    }

    /// Whether Windows lets us read its audio devices right now. It keeps trying when not.
    #[napi]
    pub fn is_working(&self) -> bool {
        self.status.is_working.load(Ordering::Relaxed)
    }

    /// Gives every app its own level back and waits until that is done. Fails if one could not be.
    #[napi]
    pub fn close(&mut self) -> napi::Result<()> {
        let _ = self.sender.send(Command::Stop);
        let Some(thread) = self.thread.take() else { return Ok(()) };
        let result = thread.join().unwrap_or_else(|_| Err("The audio thread crashed.".into()));
        result.map_err(napi::Error::from_reason)
    }
}

impl Drop for AudioEngine {
    fn drop(&mut self) {
        let _ = self.close();
    }
}
