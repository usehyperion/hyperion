use anyhow::anyhow;
use tauri::State;
use tokio::sync::Mutex;

use crate::error::Error;
use crate::{AppState, irc};

pub fn ensure_login(login: &str) -> Result<(), Error> {
    if login.is_empty() {
        tracing::error!("Received an empty channel login");
        return Err(Error::Generic(anyhow!("Channel login is empty")));
    }

    Ok(())
}

#[tracing::instrument(skip(state, is_mod))]
#[tauri::command]
pub async fn join(
    state: State<'_, Mutex<AppState>>,
    id: String,
    login: String,
    is_mod: bool,
) -> Result<(), Error> {
    ensure_login(&login)?;
    tracing::info!("Joining {login}");

    let state = state.lock().await;
    let irc = irc::client(&state)?;

    if let Some(pubsub) = &state.pubsub {
        pubsub.client().listen(&login, &id, is_mod);
    }

    irc.join(login);

    Ok(())
}

#[tauri::command]
pub async fn leave(state: State<'_, Mutex<AppState>>, login: String) -> Result<(), Error> {
    ensure_login(&login)?;
    tracing::info!("Leaving {login}");

    let state = state.lock().await;
    let irc = irc::client(&state)?;

    if let Some(pubsub) = &state.pubsub {
        pubsub.client().unlisten(&login);
    }

    irc.part(login);

    Ok(())
}
