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
use time::OffsetDateTime;

use crate::error::Error;

/// How long changes are collected for before they're written to disk.
const SAVE_DELAY: Duration = Duration::from_millis(500);

/// How long to wait before writing again after a write failed.
const SAVE_RETRY_DELAY: Duration = Duration::from_secs(5);

/// How often to try reading a file, since other programs such as virus scanners
/// can briefly lock it.
const LOAD_ATTEMPTS: u32 = 3;

const LOAD_RETRY_DELAY: Duration = Duration::from_millis(200);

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
        if !self.flush()
            && let Some(state) = self.pending.lock().unwrap().get(&id)
        {
            return Ok(state.clone());
        }

        let path = self.dir.join(id.file_name());

        let bytes = match fs::read(&path) {
            Ok(bytes) => bytes,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(StoreState::new()),
            Err(error) => return Err(error.into()),
        };

        match serde_json::from_slice(&bytes) {
            Ok(state) => Ok(state),
            Err(error) => {
                let millis = OffsetDateTime::now_utc().unix_timestamp_nanos() / 1_000_000;
                let backup = path.with_extension(format!("corrupt-{millis}.json"));

                tracing::error!(%error, ?id, ?backup, "Store is corrupt, backing it up");

                // Preserve symlinks
                fs::copy(&path, &backup)?;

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

    /// Writes the queued states and returns whether all of them were saved. Ones
    /// that weren't stay queued.
    pub fn flush(&self) -> bool {
        let _writing = self.writing.lock().unwrap();
        let pending = mem::take(&mut *self.pending.lock().unwrap());
        let mut saved = true;

        for (id, state) in pending {
            if let Err(error) = self.write(id, &state) {
                tracing::error!(%error, ?id, "Failed to save store");
                saved = false;

                // A newer state may have been queued during the write.
                self.pending.lock().unwrap().entry(id).or_insert(state);
            }
        }

        saved
    }

    fn write(&self, id: StoreId, state: &StoreState) -> Result<(), Error> {
        fs::create_dir_all(&self.dir)?;

        let path = self.dir.join(id.file_name());
        // Renaming onto a symlink would replace the link instead of its target.
        let path = fs::canonicalize(&path).unwrap_or(path);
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

#[tauri::command]
pub async fn load_store(stores: State<'_, Stores>, id: StoreId) -> Result<StoreState, Error> {
    let mut attempt = 1;

    loop {
        match stores.load(id) {
            Err(error) if attempt < LOAD_ATTEMPTS => {
                tracing::warn!(%error, ?id, attempt, "Failed to load store, retrying");

                attempt += 1;
                tokio::time::sleep(LOAD_RETRY_DELAY).await;
            }
            result => return result,
        }
    }
}

/// Writes queued changes right away, for when the app is about to exit without
/// [`tauri::RunEvent::Exit`].
#[tauri::command(async)]
pub fn flush_stores(stores: State<Stores>) {
    stores.flush();
}

// Not async, since those can run out of order and queue an older state last.
#[tauri::command]
pub fn save_store(app: AppHandle, stores: State<Stores>, id: StoreId, state: StoreState) {
    if !stores.queue(id, state) {
        return;
    }

    async_runtime::spawn(async move {
        tokio::time::sleep(SAVE_DELAY).await;

        while !app.state::<Stores>().flush() {
            tokio::time::sleep(SAVE_RETRY_DELAY).await;
        }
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
    fn keeps_a_copy_of_every_corrupt_file() {
        let TempStores(stores) = &TempStores::new("store-corrupt");
        let path = stores.dir.join(StoreId::Settings.file_name());

        fs::create_dir_all(&stores.dir).unwrap();

        let contents = [r#"{ "a": 1, "#, r#"{ "a": 2, "#];

        for content in contents {
            fs::write(&path, content).unwrap();
            assert!(stores.load(StoreId::Settings).unwrap().is_empty());

            // Backups are named after the current millisecond.
            std::thread::sleep(Duration::from_millis(2));
        }

        stores.queue(StoreId::Settings, state(json!({ "a": 3 })));
        assert!(stores.flush());

        let mut backups: Vec<_> = fs::read_dir(&stores.dir)
            .unwrap()
            .map(|entry| entry.unwrap().path())
            .filter(|entry| *entry != path)
            .collect();
        backups.sort();

        let backups: Vec<_> = backups
            .iter()
            .map(|backup| fs::read_to_string(backup).unwrap())
            .collect();
        assert_eq!(backups, contents);
    }

    #[test]
    fn keeps_states_that_failed_to_save() {
        let TempStores(stores) = &TempStores::new("store-retry");
        let path = stores.dir.join(StoreId::Settings.file_name());
        let blocker = path.with_extension("json.tmp");

        // A directory in place of the temporary file makes writing fail.
        fs::create_dir_all(&blocker).unwrap();

        stores.queue(StoreId::Settings, state(json!({ "a": 1 })));
        assert!(!stores.flush());

        assert_eq!(
            stores.load(StoreId::Settings).unwrap(),
            state(json!({ "a": 1 }))
        );

        fs::remove_dir(&blocker).unwrap();
        assert!(stores.flush());

        let saved: StoreState = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(saved, state(json!({ "a": 1 })));
    }

    #[cfg(unix)]
    #[test]
    fn saves_through_symlinks() {
        let TempStores(stores) = &TempStores::new("store-symlink");
        let path = stores.dir.join(StoreId::Settings.file_name());
        let target = stores.dir.join("dotfiles").join("hyperion.json");

        fs::create_dir_all(target.parent().unwrap()).unwrap();
        fs::write(&target, r#"{ "a": 1, "#).unwrap();
        std::os::unix::fs::symlink(&target, &path).unwrap();

        // Neither backing up a corrupt file nor saving may replace the link.
        stores.load(StoreId::Settings).unwrap();
        stores.queue(StoreId::Settings, state(json!({ "a": 2 })));
        assert!(stores.flush());

        assert!(path.is_symlink());

        let saved: StoreState = serde_json::from_slice(&fs::read(&target).unwrap()).unwrap();
        assert_eq!(saved, state(json!({ "a": 2 })));
    }
}
