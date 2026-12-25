use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize)]
struct FsWatchPayload {
    id: String,
    path: String,
    kind: &'static str,
}

struct ManagedWatch {
    _watcher: RecommendedWatcher,
    _plugin_id: String,
}

pub struct FsWatcherManager {
    watches: Arc<Mutex<HashMap<String, ManagedWatch>>>,
}

pub fn map_event_kind(kind: &EventKind) -> Option<&'static str> {
    match kind {
        EventKind::Create(_) => Some("create"),
        EventKind::Modify(_) => Some("modify"),
        EventKind::Remove(_) => Some("remove"),
        _ => None,
    }
}

impl FsWatcherManager {
    pub fn new() -> Self {
        Self {
            watches: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn watch(&self, app: AppHandle, plugin_id: String, path: String) -> Result<String, String> {
        let target = Path::new(&path);
        if !target.exists() {
            return Err(format!("cannot watch '{}': path does not exist", path));
        }

        let id = Uuid::new_v4().to_string();
        let event_id = id.clone();
        let mode = if target.is_dir() {
            RecursiveMode::Recursive
        } else {
            RecursiveMode::NonRecursive
        };

        let mut watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
            let Ok(event) = res else {
                return;
            };
            let Some(kind) = map_event_kind(&event.kind) else {
                return;
            };
            for changed_path in event.paths {
                let _ = app.emit(
                    "fs:watch",
                    FsWatchPayload {
                        id: event_id.clone(),
                        path: changed_path.to_string_lossy().into_owned(),
                        kind,
                    },
                );
            }
        })
        .map_err(|e| format!("failed to initialize file watcher: {}", e))?;

        watcher
            .watch(target, mode)
            .map_err(|e| format!("failed to watch '{}': {}", path, e))?;

        self.watches.lock().unwrap().insert(
            id.clone(),
            ManagedWatch {
                _watcher: watcher,
                _plugin_id: plugin_id,
            },
        );

        Ok(id)
    }

    pub fn unwatch(&self, id: &str) {
        self.watches.lock().unwrap().remove(id);
    }

    pub fn unwatch_all(&self) {
        self.watches.lock().unwrap().clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use notify::event::{AccessKind, CreateKind, ModifyKind, RemoveKind};

    #[test]
    fn maps_notify_event_kinds() {
        assert_eq!(
            map_event_kind(&EventKind::Create(CreateKind::File)),
            Some("create")
        );
        assert_eq!(
            map_event_kind(&EventKind::Modify(ModifyKind::Any)),
            Some("modify")
        );
        assert_eq!(
            map_event_kind(&EventKind::Remove(RemoveKind::File)),
            Some("remove")
        );
        assert_eq!(
            map_event_kind(&EventKind::Access(AccessKind::Any)),
            None
        );
        assert_eq!(map_event_kind(&EventKind::Other), None);
    }
}
