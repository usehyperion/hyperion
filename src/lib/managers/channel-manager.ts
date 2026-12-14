import { SvelteMap } from "svelte/reactivity";

import type { StreamSource } from "#lib/models/stream.svelte.ts";
import type { User } from "#lib/models/user.svelte.ts";
import type { TwitchClient } from "#lib/twitch/client.ts";
import { searchSuggestionsQuery, streamsQuery } from "#lib/graphql/twitch.ts";
import { Channel } from "#lib/models/channel.svelte.ts";
import { chunk } from "#lib/util/index.ts";

export class ChannelManager extends SvelteMap<string, Channel> {
	// Channels that are known but not listed, e.g. shared chat sources.
	readonly #unlisted = new Map<string, Promise<Channel>>();

	public constructor(public readonly client: TwitchClient) {
		super();
	}

	public override delete(id: string) {
		this.get(id)?.dispose();

		return super.delete(id);
	}

	public override clear() {
		for (const channel of this.values()) {
			channel.dispose();
		}

		this.#unlisted.clear();
		super.clear();
	}

	public getByLogin(login: string) {
		return this.values().find((c) => c.user.username === login);
	}

	public add(user: User, stream?: StreamSource) {
		const channel = new Channel(this.client, user, stream);
		this.set(channel.id, channel);

		return channel;
	}

	/**
	 * Finds a channel by login, adding it as ephemeral if it isn't known yet.
	 */
	public async resolveLogin(login: string) {
		let channel = this.getByLogin(login);

		if (!channel) {
			const user = await this.client.users.fetch(login, { by: "login" });

			channel = this.add(user);
			channel.ephemeral = true;
		}

		return channel;
	}

	/**
	 * Searches Twitch for channels matching the query.
	 */
	public async search(query: string, signal?: AbortSignal) {
		const { searchSuggestions } = await this.client.gql(
			searchSuggestionsQuery,
			{ query },
			{ signal },
		);

		return (searchSuggestions?.edges ?? []).flatMap(({ node }) =>
			node.content?.__typename === "SearchSuggestionChannel" ? [node.content] : [],
		);
	}

	/**
	 * Refreshes which channels are live.
	 */
	public async refreshStreams() {
		// Twitch looks up at most 100 users per request.
		const pages = await Promise.all(
			chunk(this.keys().toArray(), 100).map((ids) => this.client.gql(streamsQuery, { ids })),
		);

		const users = new Map(
			pages.flatMap(({ users }) =>
				(users ?? []).flatMap((user) => (user ? [[user.id, user] as const] : [])),
			),
		);

		for (const channel of this.values()) {
			const user = users.get(channel.id);

			if (user) {
				channel.stream.update(user);
			} else {
				channel.stream.end();
			}
		}
	}

	/**
	 * Retrieves the channel without listing it if it isn't known yet.
	 */
	public async fetchUnlisted(id: string) {
		const listed = this.get(id);

		if (listed) {
			return listed;
		}

		return this.#unlisted.getOrInsertComputed(id, () =>
			this.client.users.fetch(id).then(
				(user) => new Channel(this.client, user),
				(error: unknown) => {
					// Let the next lookup try again.
					this.#unlisted.delete(id);
					throw error;
				},
			),
		);
	}
}
