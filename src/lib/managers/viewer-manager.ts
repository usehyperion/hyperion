import { SvelteMap } from "svelte/reactivity";

import type { Channel } from "#lib/models/channel.svelte.ts";
import type { User } from "#lib/models/user.svelte.ts";
import { Viewer } from "#lib/models/viewer.svelte.ts";

export class ViewerManager extends SvelteMap<string, Viewer> {
	readonly #logins = new Map<string, Viewer>();

	public constructor(public readonly channel: Channel) {
		super();
	}

	public override set(id: string, viewer: Viewer) {
		super.set(id, viewer);
		this.#logins.set(viewer.username, viewer);

		return this;
	}

	public override delete(id: string) {
		const viewer = this.get(id);

		if (viewer) {
			this.#logins.delete(viewer.username);
		}

		return super.delete(id);
	}

	public override clear() {
		super.clear();
		this.#logins.clear();
	}

	public getByLogin(login: string) {
		const viewer = this.#logins.get(login);

		return viewer?.username === login ? viewer : undefined;
	}

	public from(user: User) {
		return this.getOrInsertComputed(user.id, () => new Viewer(this.channel, user));
	}

	public async fetch(id: string) {
		const cached = this.get(id);

		if (cached) {
			return cached;
		}

		const user = await this.channel.client.users.fetch(id);
		return this.from(user);
	}

	public async fetchByLogin(login: string) {
		const cached = this.getByLogin(login);

		if (cached) {
			return cached;
		}

		const user = await this.channel.client.users.fetch(login, { by: "login" });
		return this.from(user);
	}
}
