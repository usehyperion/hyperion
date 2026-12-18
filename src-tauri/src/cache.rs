use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{Connection, ErrorCode, OptionalExtension, params};
use serde_json::Value;
use tauri::ipc::Response;
use tauri::{State, async_runtime};

use crate::error::Error;

const ZSTD_LEVEL: i32 = 3;

#[derive(Clone)]
pub struct Cache(Arc<Mutex<Connection>>);

impl Cache {
    pub fn open(path: &Path) -> Self {
        match Self::init(Connection::open(path)) {
            Ok(cache) => return cache,
            Err(error) if is_corrupt(&error) => {
                tracing::warn!(%error, "Cache is corrupt, recreating it");
            }
            Err(error) => {
                tracing::error!(%error, "Failed to open cache, falling back to memory");
                return Self::in_memory();
            }
        }

        for suffix in ["", "-wal", "-shm"] {
            let mut file = path.as_os_str().to_owned();
            file.push(suffix);

            let _ = fs::remove_file(file);
        }

        match Self::init(Connection::open(path)) {
            Ok(cache) => cache,
            Err(error) => {
                tracing::error!(%error, "Failed to recreate cache, falling back to memory");
                Self::in_memory()
            }
        }
    }

    fn in_memory() -> Self {
        Self::init(Connection::open_in_memory()).expect("failed to open in-memory cache")
    }

    fn init(conn: rusqlite::Result<Connection>) -> rusqlite::Result<Self> {
        let conn = conn?;

        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
            PRAGMA synchronous = NORMAL;

            CREATE TABLE IF NOT EXISTS cache (
                key TEXT PRIMARY KEY,
                value BLOB NOT NULL,
                expires_at INTEGER
            );",
        )?;

        // Expired rows are filtered out on read, so purging once per launch is
        // enough to keep the file from growing.
        conn.execute("DELETE FROM cache WHERE expires_at <= ?1", [now()])?;

        Ok(Self(Arc::new(Mutex::new(conn))))
    }

    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, Error> {
        let blob: Option<Vec<u8>> = self
            .0
            .lock()
            .unwrap()
            .query_row(
                "SELECT value FROM cache WHERE key = ?1 AND (expires_at IS NULL OR expires_at > ?2)",
                params![key, now()],
                |row| row.get(0),
            )
            .optional()?;

        let Some(blob) = blob else {
            return Ok(None);
        };

        Ok(Some(zstd::decode_all(blob.as_slice())?))
    }

    fn set(&self, key: &str, value: &Value, ttl: Option<u64>) -> Result<(), Error> {
        let json = serde_json::to_vec(value)?;
        let blob = zstd::encode_all(json.as_slice(), ZSTD_LEVEL)?;
        let expires_at = ttl.map(|ttl| now() + ttl as i64);

        self.0.lock().unwrap().execute(
            "INSERT OR REPLACE INTO cache (key, value, expires_at) VALUES (?1, ?2, ?3)",
            params![key, blob, expires_at],
        )?;

        Ok(())
    }

    fn remove(&self, key: &str) -> Result<(), Error> {
        self.0
            .lock()
            .unwrap()
            .execute("DELETE FROM cache WHERE key = ?1", [key])?;

        Ok(())
    }

    fn clear(&self) -> Result<(), Error> {
        self.0
            .lock()
            .unwrap()
            .execute_batch("DELETE FROM cache; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);")?;

        Ok(())
    }

    /// Returns how many bytes the cache takes up on disk, including the WAL
    /// file and free pages, or zero if clearing it wouldn't free anything.
    fn size(&self) -> Result<u64, Error> {
        let conn = self.0.lock().unwrap();

        let reclaimable: bool = conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM cache)
                OR (SELECT freelist_count FROM pragma_freelist_count()) > 0",
            [],
            |row| row.get(0),
        )?;

        if !reclaimable {
            return Ok(0);
        }

        let Some(path) = conn.path().filter(|path| !path.is_empty()) else {
            // In-memory fallback, which has no files.
            let size: i64 = conn.query_row(
                "SELECT page_count * page_size FROM pragma_page_count(), pragma_page_size()",
                [],
                |row| row.get(0),
            )?;

            return Ok(size as u64);
        };

        let size = ["", "-wal"]
            .into_iter()
            .filter_map(|suffix| fs::metadata(format!("{path}{suffix}")).ok())
            .map(|metadata| metadata.len())
            .sum();

        Ok(size)
    }
}

fn is_corrupt(error: &rusqlite::Error) -> bool {
    matches!(
        error.sqlite_error_code(),
        Some(ErrorCode::DatabaseCorrupt | ErrorCode::NotADatabase)
    )
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64
}

async fn blocking<T, F>(cache: &Cache, f: F) -> Result<T, Error>
where
    T: Send + 'static,
    F: FnOnce(&Cache) -> Result<T, Error> + Send + 'static,
{
    let cache = cache.clone();

    async_runtime::spawn_blocking(move || f(&cache))
        .await
        .map_err(anyhow::Error::from)?
}

#[tauri::command]
pub async fn cache_get(cache: State<'_, Cache>, key: String) -> Result<Response, Error> {
    let json = blocking(&cache, move |cache| cache.get(&key)).await?;

    Ok(Response::new(json.unwrap_or_default()))
}

#[tauri::command]
pub async fn cache_set(
    cache: State<'_, Cache>,
    key: String,
    value: Value,
    ttl: Option<u64>,
) -> Result<(), Error> {
    blocking(&cache, move |cache| cache.set(&key, &value, ttl)).await
}

#[tauri::command]
pub async fn cache_remove(cache: State<'_, Cache>, key: String) -> Result<(), Error> {
    blocking(&cache, move |cache| cache.remove(&key)).await
}

#[tauri::command]
pub async fn cache_clear(cache: State<'_, Cache>) -> Result<(), Error> {
    blocking(&cache, Cache::clear).await
}

#[tauri::command]
pub async fn cache_size(cache: State<'_, Cache>) -> Result<u64, Error> {
    blocking(&cache, Cache::size).await
}
