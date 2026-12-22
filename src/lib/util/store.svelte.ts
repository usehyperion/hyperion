import { invoke } from "@tauri-apps/api/core";

import { log } from "#lib/log.ts";

export class Store<T extends object> {
	public state: T;

	readonly #id: string;
	readonly #restore: (state: T) => T;

	/**
	 * @param id One of the ids known to the backend.
	 * @param defaults The values of keys that haven't been saved yet.
	 * @param restore Adjusts the loaded state before it's used.
	 */
	public constructor(id: string, defaults: T, restore = (state: T) => state) {
		this.state = $state(defaults);

		this.#id = id;
		this.#restore = restore;
	}

	/**
	 * Loads the saved state, then saves every change from there on. Nothing is saved if loading
	 * fails, since that would overwrite the file with the defaults.
	 */
	public async start() {
		const saved = await invoke<Partial<T>>("load_store", { id: this.#id });
		this.state = this.#restore({ ...this.state, ...saved });

		$effect.root(() => {
			$effect(() => {
				invoke("save_store", { id: this.#id, state: $state.snapshot(this.state) }).catch(
					log.swallow(`Failed to save ${this.#id}`),
				);
			});
		});
	}
}
