use std::collections::HashMap;
use std::future::Future;
use std::num::NonZeroUsize;
use std::sync::Mutex;
use std::time::Duration;

use futures::future::{AbortHandle, Abortable};

/// How long a listener waits for a response before it gives up. A response
/// that arrives later is ignored.
const DEFAULT_TTL: Duration = Duration::from_mins(15);

/// How many listeners may wait at once. Registering another one aborts the
/// oldest.
const DEFAULT_MAX_ACTIVE: NonZeroUsize = NonZeroUsize::new(25).unwrap();

#[derive(Debug)]
pub struct Listeners {
    ttl: Duration,
    max_active: NonZeroUsize,
    state: Mutex<State>,
}

#[derive(Debug, Default)]
struct State {
    next_seq: u64,
    active: HashMap<Key, Listener>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum Key {
    /// Supplied by the caller, so a later notification with the same id
    /// replaces this one.
    Named(String),
    /// Never collides with another listener.
    Anonymous(u64),
}

#[derive(Debug)]
struct Listener {
    /// Orders listeners by registration, so the oldest is evicted first.
    seq: u64,
    abort: AbortHandle,
}

impl Listeners {
    pub fn new(ttl: Duration, max_active: NonZeroUsize) -> Self {
        Self {
            ttl,
            max_active,
            state: Mutex::default(),
        }
    }

    /// Awaits `future` as a tracked listener. Resolves to `None` if the
    /// listener expires, is replaced by a listener with the same `id`, or is
    /// evicted to stay within the limit.
    ///
    /// The previous listener with the same `id` is aborted before `future`
    /// is first polled.
    pub async fn track<F: Future>(&self, id: Option<String>, future: F) -> Option<F::Output> {
        let (abort, registration) = AbortHandle::new_pair();
        let entry = self.register(id, abort);

        match tokio::time::timeout(self.ttl, Abortable::new(future, registration)).await {
            Ok(Ok(output)) => Some(output),
            Ok(Err(_aborted)) => None,
            Err(_elapsed) => {
                tracing::debug!(key = ?entry.key, "Notification listener expired");
                None
            }
        }
    }

    fn register(&self, id: Option<String>, abort: AbortHandle) -> Entry<'_> {
        let mut state = self.state.lock().expect("lock poisoned");

        let seq = state.next_seq;
        state.next_seq += 1;

        let key = id.map_or(Key::Anonymous(seq), Key::Named);

        if let Some(previous) = state.active.remove(&key) {
            tracing::debug!(?key, "Notification listener replaced");
            previous.abort.abort();
        }

        // Every insert happens here after making room, so evicting one is
        // enough to stay within the limit.
        if state.active.len() >= self.max_active.get()
            && let Some(oldest) = state
                .active
                .iter()
                .min_by_key(|(_, listener)| listener.seq)
                .map(|(key, _)| key.clone())
            && let Some(evicted) = state.active.remove(&oldest)
        {
            tracing::debug!(key = ?oldest, "Notification listener evicted");
            evicted.abort.abort();
        }

        state.active.insert(key.clone(), Listener { seq, abort });

        Entry {
            listeners: self,
            key,
            seq,
        }
    }

    #[cfg(test)]
    fn active(&self) -> usize {
        self.state.lock().expect("lock poisoned").active.len()
    }
}

impl Default for Listeners {
    fn default() -> Self {
        Self::new(DEFAULT_TTL, DEFAULT_MAX_ACTIVE)
    }
}

/// Removes a listener from the map once its future ends or is dropped.
struct Entry<'a> {
    listeners: &'a Listeners,
    key: Key,
    seq: u64,
}

impl Drop for Entry<'_> {
    fn drop(&mut self) {
        let Ok(mut state) = self.listeners.state.lock() else {
            return;
        };

        // A replacement registers under the same key before this entry drops,
        // so only remove the listener this entry registered.
        if state
            .active
            .get(&self.key)
            .is_some_and(|listener| listener.seq == self.seq)
        {
            state.active.remove(&self.key);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::future;
    use std::sync::Arc;

    use super::*;

    const LONG: Duration = Duration::from_secs(60);

    fn max(n: usize) -> NonZeroUsize {
        NonZeroUsize::new(n).expect("limit is non-zero")
    }

    async fn settle() {
        tokio::time::sleep(Duration::from_millis(10)).await;
    }

    #[tokio::test]
    async fn returns_output_and_untracks() {
        let listeners = Listeners::new(LONG, max(4));
        let output = listeners.track(Some("a".into()), async { 1 }).await;

        assert_eq!(output, Some(1));
        assert_eq!(listeners.active(), 0);
    }

    #[tokio::test]
    async fn expires_after_ttl() {
        let listeners = Listeners::new(Duration::from_millis(20), max(4));
        let output = listeners.track(None, future::pending::<()>()).await;

        assert_eq!(output, None);
        assert_eq!(listeners.active(), 0);
    }

    #[tokio::test]
    async fn same_id_replaces_previous() {
        let listeners = Arc::new(Listeners::new(LONG, max(4)));

        let first = tokio::spawn({
            let listeners = Arc::clone(&listeners);
            async move {
                listeners
                    .track(Some("a".into()), future::pending::<()>())
                    .await
            }
        });

        settle().await;

        let second = tokio::spawn({
            let listeners = Arc::clone(&listeners);
            async move {
                listeners
                    .track(Some("a".into()), future::pending::<()>())
                    .await
            }
        });

        assert_eq!(first.await.expect("task panicked"), None);

        settle().await;
        assert_eq!(listeners.active(), 1, "the replacement stays tracked");

        second.abort();
    }

    #[tokio::test]
    async fn evicts_oldest_at_limit() {
        let listeners = Arc::new(Listeners::new(LONG, max(2)));
        let mut tasks = Vec::new();

        for _ in 0..3 {
            let listeners = Arc::clone(&listeners);

            tasks.push(tokio::spawn(async move {
                listeners.track(None, future::pending::<()>()).await
            }));

            settle().await;
        }

        let oldest = tasks.remove(0);

        assert_eq!(oldest.await.expect("task panicked"), None);
        assert_eq!(listeners.active(), 2);

        for task in tasks {
            assert!(!task.is_finished(), "newer listeners keep waiting");
            task.abort();
        }
    }

    #[tokio::test]
    async fn dropped_future_untracks() {
        let listeners = Listeners::new(LONG, max(4));

        {
            let tracked = listeners.track(None, future::pending::<()>());
            let _ = tokio::time::timeout(Duration::from_millis(10), tracked).await;
        }

        assert_eq!(listeners.active(), 0);
    }
}
