import type { User as ApiUser } from "#lib/graphql/twitch.ts";
import type { TwitchClient } from "#lib/twitch/client.ts";
import { ApiError } from "#lib/errors/api-error.ts";
import {
	blockUserMutation,
	unblockUserMutation,
	userAvatarsQuery,
	userQuery,
} from "#lib/graphql/twitch.ts";
import { User } from "#lib/models/user.svelte.ts";
import { chunk } from "#lib/util/index.ts";

export interface UserFetchOptions {
	by?: "id" | "login";
}

export class UserManager extends Map<string, User> {
	readonly #logins = new Map<string, User>();
	readonly #avatarsInFlight = new Set<string>();

	public constructor(public readonly client: TwitchClient) {
		super();
	}

	public from(data: ApiUser) {
		const user = this.getOrInsertComputed(data.id, () => new User(this.client, data));
		this.#logins.set(user.username, user);

		return user;
	}

	public getByLogin(login: string) {
		const user = this.#logins.get(login);

		// Indexed under the login they had when added, which may have changed.
		return user?.username === login ? user : undefined;
	}

	/**
	 * Retrieves the user, reusing the cache if they've been seen before.
	 */
	public async fetch(idOrLogin: string, { by = "id" }: UserFetchOptions = {}) {
		const cached = by === "id" ? this.get(idOrLogin) : this.getByLogin(idOrLogin);

		if (cached) {
			return cached;
		}

		const { user: data } = await this.client.gql(userQuery, {
			id: by === "id" ? idOrLogin : null,
			login: by === "login" ? idOrLogin : null,
		});

		if (!data) {
			throw new ApiError(404, `User ${idOrLogin} not found.`);
		}

		return this.from(data);
	}

	/**
	 * Populates {@link User.avatarUrl} for the given users in the background.
	 */
	public async fetchAvatars(users: User[]) {
		const pending = new Map<string, User>();

		for (const user of users) {
			if (user.avatarUrl || this.#avatarsInFlight.has(user.id)) {
				continue;
			}

			pending.set(user.id, user);
		}

		if (!pending.size) {
			return;
		}

		for (const id of pending.keys()) {
			this.#avatarsInFlight.add(id);
		}

		try {
			for (const ids of chunk([...pending.keys()], 100)) {
				// oxlint-disable-next-line no-await-in-loop - serial to avoid bursting the api
				const { users: data } = await this.client.gql(userAvatarsQuery, { ids });

				for (const entry of data ?? []) {
					const user = entry && pending.get(entry.id);

					if (user && entry.profileImageURL) {
						user.avatarUrl = entry.profileImageURL;
					}
				}
			}
		} finally {
			for (const id of pending.keys()) {
				this.#avatarsInFlight.delete(id);
			}
		}
	}

	public async block(id: string) {
		await this.client.gql(blockUserMutation, { target: id });
	}

	public async unblock(id: string) {
		await this.client.gql(unblockUserMutation, { target: id });
	}
}
