pub mod config_store;
pub mod process_manager;
pub mod pty_manager;
pub mod sidecar_manager;
pub mod watcher;

/// Abstraction over Tauri event emission so core managers can be tested without a GUI runtime.
pub trait EventSink: Clone + Send + 'static {
    fn emit_json(&self, event: &str, payload: serde_json::Value);
}

impl EventSink for tauri::AppHandle {
    fn emit_json(&self, event: &str, payload: serde_json::Value) {
        let _ = tauri::Emitter::emit(self, event, payload);
    }
}

#[cfg(test)]
pub mod test_support {
    use super::EventSink;
    use serde_json::Value;
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    #[derive(Clone, Default)]
    pub struct RecordingEmitter {
        events: Arc<Mutex<Vec<(String, Value)>>>,
    }

    impl RecordingEmitter {
        pub fn new() -> Self {
            Self::default()
        }

        pub fn events(&self) -> Vec<(String, Value)> {
            self.events.lock().unwrap().clone()
        }

        pub fn wait_for<F>(&self, timeout: Duration, predicate: F) -> Option<(String, Value)>
        where
            F: Fn(&str, &Value) -> bool,
        {
            let deadline = Instant::now() + timeout;
            loop {
                if let Some(found) = self
                    .events
                    .lock()
                    .unwrap()
                    .iter()
                    .find(|(e, v)| predicate(e, v))
                    .cloned()
                {
                    return Some(found);
                }
                if Instant::now() >= deadline {
                    return None;
                }
                std::thread::sleep(Duration::from_millis(15));
            }
        }
    }

    impl EventSink for RecordingEmitter {
        fn emit_json(&self, event: &str, payload: Value) {
            self.events.lock().unwrap().push((event.to_string(), payload));
        }
    }
}
