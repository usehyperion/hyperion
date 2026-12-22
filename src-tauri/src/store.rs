//! JSON files the frontend persists its state in.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::mem;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{Map, Value};
use tauri::{AppHandle, Manager, State, async_runtime};

use crate::error::Error;

/// How long changes are collected for before they're written to disk.
const SAVE_DELAY: Duration = Duration::from_millis(500);

type StoreState = Map<String, Value>;

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum StoreId {
    Settings,
    Storage,
}

impl StoreId {
    fn file_name(self) -> &'static str {
        // Debug builds share the data directory with the installed app.
        match (self, cfg!(debug_assertions)) {
            (Self::Settings, false) => "settings.json",
            (Self::Settings, true) => "settings.dev.json",
            (Self::Storage, false) => "storage.json",
            (Self::Storage, true) => "storage.dev.json",
        }
    }
}

pub struct Stores {
    dir: PathBuf,
    pending: Mutex<HashMap<StoreId, StoreState>>,
    /// Held while writing instead of `pending`, so that saving never waits for
    /// the disk.
    writing: Mutex<()>,
}

impl Stores {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            pending: Mutex::default(),
            writing: Mutex::default(),
        }
    }

    fn load(&self, id: StoreId) -> Result<StoreState, Error> {
        // The webview can reload before its last changes were written.
        self.flush();

        let path = self.dir.join(id.file_name());

        let bytes = match fs::read(&path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(StoreState::new()),
            Err(error) => return Err(error.into()),
        };

        match serde_json::from_slice(&bytes) {
            Ok(state) => Ok(state),
            Err(error) => {
                tracing::error!(%error, ?id, "Store is corrupt, moving it aside");
                fs::rename(&path, path.with_extension("corrupt.json"))?;

                Ok(StoreState::new())
            }
        }
    }

    /// Queues the state to be written by the next [`flush`](Self::flush).
    /// Returns whether nothing else was queued.
    fn queue(&self, id: StoreId, state: StoreState) -> bool {
        let mut pending = self.pending.lock().unwrap();
        let first = pending.is_empty();
        pending.insert(id, state);

        first
    }

    pub fn flush(&self) {
        let _writing = self.writing.lock().unwrap();
        let pending = mem::take(&mut *self.pending.lock().unwrap());

        for (id, state) in pending {
            if let Err(error) = self.write(id, &state) {
                tracing::error!(%error, ?id, "Failed to save store");
            }
        }
    }

    fn write(&self, id: StoreId, state: &StoreState) -> Result<(), Error> {
        fs::create_dir_all(&self.dir)?;

        let path = self.dir.join(id.file_name());
        let temp = path.with_extension("json.tmp");

        // Replacing the file in one step keeps the old one intact if the app or
        // system crashes halfway through.
        let mut file = File::create(&temp)?;
        file.write_all(&serde_json::to_vec_pretty(state)?)?;
        file.sync_all()?;
        drop(file);

        fs::rename(temp, path)?;

        Ok(())
    }
}

#[tauri::command(async)]
pub fn load_store(stores: State<Stores>, id: StoreId) -> Result<StoreState, Error> {
    stores.load(id)
}

// Not async, since those can run out of order and queue an older state last.
#[tauri::command]
pub fn save_store(app: AppHandle, stores: State<Stores>, id: StoreId, state: StoreState) {
    if !stores.queue(id, state) {
        return;
    }

    async_runtime::spawn(async move {
        tokio::time::sleep(SAVE_DELAY).await;
        app.state::<Stores>().flush();
    });
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    struct TempStores(Stores);

    impl TempStores {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("hyperion-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);

            Self(Stores::new(dir))
        }
    }

    impl Drop for TempStores {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0.dir);
        }
    }

    fn state(value: Value) -> StoreState {
        serde_json::from_value(value).unwrap()
    }

    #[test]
    fn loads_the_latest_queued_state() {
        let TempStores(stores) = &TempStores::new("store-latest");

        assert!(stores.load(StoreId::Settings).unwrap().is_empty());

        assert!(stores.queue(StoreId::Settings, state(json!({ "a": 1 }))));
        assert!(!stores.queue(StoreId::Settings, state(json!({ "z": 1, "a": 2 }))));
        assert!(!stores.queue(StoreId::Storage, state(json!({ "b": 3 }))));

        let settings = stores.load(StoreId::Settings).unwrap();

        // Keys keep their order so that the file stays readable.
        assert_eq!(
            serde_json::to_string(&settings).unwrap(),
            r#"{"z":1,"a":2}"#
        );
        assert_eq!(
            stores.load(StoreId::Storage).unwrap(),
            state(json!({ "b": 3 }))
        );
    }

    #[test]
    fn keeps_a_copy_of_corrupt_files() {
        let TempStores(stores) = &TempStores::new("store-corrupt");
        let path = stores.dir.join(StoreId::Settings.file_name());

        fs::create_dir_all(&stores.dir).unwrap();
        fs::write(&path, r#"{ "a": 1, "#).unwrap();

        assert!(stores.load(StoreId::Settings).unwrap().is_empty());

        stores.queue(StoreId::Settings, state(json!({ "a": 2 })));
        stores.flush();

        let backup = fs::read_to_string(path.with_extension("corrupt.json")).unwrap();
        assert_eq!(backup, r#"{ "a": 1, "#);
    }
}
