import type { Update } from "@tauri-apps/plugin-updater";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";

import { log } from "#lib/log.ts";
import { platform } from "#lib/util/index.ts";

class Updater {
	/**
	 * Whether an update has been downloaded and is waiting for a restart.
	 */
	public ready = $state(false);

	/**
	 * Whether the last attempt to restart into the update failed.
	 */
	public failed = $state(false);

	/**
	 * The downloaded update, if any.
	 */
	public update = $state.raw<Update | null>(null);

	readonly #deferred = platform !== "macos";

	#pending = false;
	#unlisten: (() => void) | null = null;

	public async check() {
		if (this.#pending || this.ready) {
			return;
		}
		this.#pending = true;

		let update: Update | null = null;

		try {
			update = await check();

			if (!update) {
				return;
			}

			await update.download();

			this.update = update;

			if (this.#deferred) {
				await this.#installOnClose();
			} else {
				await update.install();
			}

			this.ready = true;
		} catch (error) {
			this.update = null;
			await update?.close();
			await log.error("Failed to update", error);
		} finally {
			this.#pending = false;
		}
	}

	public async restart() {
		this.failed = false;

		try {
			if (this.#deferred) {
				// Installing now, so don't install again when the window closes.
				this.#unlisten?.();
				this.#unlisten = null;

				try {
					await this.#install();
				} catch (error) {
					await this.#installOnClose();
					throw error;
				}
			}

			// The Windows installer exits the app and relaunches it once it's done.
			if (platform !== "windows") {
				await relaunch();
			}
		} catch (error) {
			this.failed = true;
			await log.error("Failed to restart to update", error);
		}
	}

	async #install(restartAfterInstall = true) {
		// The Windows installer kills the app before it can save on exit.
		await invoke("flush_stores").catch(log.swallow("Failed to save before updating"));
		await this.update?.install({ restartAfterInstall });
	}

	/**
	 * Runs the installer when the main window is closed.
	 */
	async #installOnClose() {
		if (this.#unlisten) {
			return;
		}

		this.#unlisten = await getCurrentWindow().onCloseRequested(async () => {
			try {
				await this.#install(false);
			} catch (error) {
				await log.error("Failed to install update on close", error);
			}
		});
	}
}

export const updater = new Updater();
