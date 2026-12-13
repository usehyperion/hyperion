import { SvelteMap, SvelteSet } from "svelte/reactivity";

import type { EmoteSet } from "#lib/emotes.ts";
import type { EmoteProvider } from "#lib/plugins/registry.ts";
import type { TwitchClient } from "#lib/twitch/client.ts";
import type { Latest, Once } from "#lib/util/resource.ts";
import * as cache from "#lib/cache.ts";
import { describeTwitchSet, fromProvider, transformTwitchEmote } from "#lib/emotes.ts";
import {
	emoteSetsQuery,
	followsQuery,
	moderatesQuery,
	whispersQuery,
} from "#lib/graphql/twitch.ts";
import { log } from "#lib/log.ts";
import { emoteProviders } from "#lib/plugins/registry.ts";
import { latest, once } from "#lib/util/resource.ts";

import { Stream } from "./stream.svelte";
import { User } from "./user.svelte";
import { Whisper } from "./whisper.svelte";

export interface Followed {
	user: User;
	stream: Stream | null;
}

async function fetchFollowing(client: TwitchClient, id: string) {
	return client.paginate(followsQuery, { id }, (data) => data.user?.follows);
}

type FollowedData = Awaited<ReturnType<typeof fetchFollowing>>;

export class CurrentUser extends User {
	public readonly whispers = new SvelteMap<string, Whisper>();

	/**
	 * The emote sets the current user is entitled to use.
	 */
	public readonly emoteSets = new SvelteMap<string, EmoteSet>();

	/**
	 * The ids of the channels the current user moderates for.
	 */
	readonly #moderating = new SvelteSet<string>();

	public readonly loadModerating = once(async () => {
		const moderates = await this.client.paginate(
			moderatesQuery,
			{},
			(data) => data.moderatedChannels,
		);

		for (const { id } of moderates) {
			this.#moderating.add(id);
		}
	});

	/**
	 * Refreshes the profile, which may have changed since the session was stored.
	 */
	public readonly loadProfile = once(() => this.#loadProfile());

	public readonly loadFollowing = once(async () => {
		const data = await cache.revalidate(
			`following:${this.id}`,
			() => fetchFollowing(this.client, this.id),
			{
				// Who's live changes constantly, so cached follows are only
				// shown until they've been refetched.
				fresh: 0,
				onRevalidate: (data) => this.onFollowingRevalidated?.(this.#toFollowed(data)),
			},
		);

		return this.#toFollowed(data);
	});

	public readonly loadWhispers = once(() => this.#loadWhispers());
	public onFollowingRevalidated: ((follows: Followed[]) => void) | null = null;

	readonly #twitchSets = once(() => this.#fetchTwitchEmotes());

	/**
	 * The loads of each provider's sets, keyed by provider name.
	 */
	readonly #providerSets = new Map<string, { load: Once<void>; request: Latest }>();

	public constructor(user: User) {
		super(user.client, user.data);

		// Users always moderate their own channel.
		this.#moderating.add(this.id);
	}

	public get unreadWhispers() {
		return this.whispers.values().reduce((total, whisper) => total + whisper.unread, 0);
	}

	/**
	 * The emotes the current user can use in any channel.
	 */
	public get ownEmotes() {
		return this.emoteSets.values().flatMap((set) => set.emotes);
	}

	public moderates(channelId: string) {
		return this.#moderating.has(channelId);
	}

	public setModerating(channelId: string, moderating: boolean) {
		if (moderating) {
			this.#moderating.add(channelId);
		} else if (channelId !== this.id) {
			this.#moderating.delete(channelId);
		}
	}

	/**
	 * Loads the emote sets from Twitch and the enabled providers that haven't been loaded yet, and
	 * removes the sets of providers that were disabled or unregistered since.
	 */
	public async loadEmoteSets() {
		this.#pruneProviderSets();

		const loads: [string, Once<void>][] = [["Twitch", this.#twitchSets]];

		for (const provider of emoteProviders.values()) {
			if (!provider.userSets || !provider.enabled()) {
				continue;
			}

			const entry = this.#providerSets.getOrInsertComputed(provider.name, () => {
				const request = latest();
				const load = once(() => this.#fetchProviderSets(provider, request.next()));

				return { load, request };
			});

			loads.push([provider.name, entry.load]);
		}

		await Promise.all(
			loads.map(async ([name, load]) => {
				try {
					await load();
				} catch (error) {
					log.warn(`Failed to load ${name} emote sets`, error);
				}
			}),
		);
	}

	async #loadProfile() {
		const previous = this.data;

		await this.fetch();

		// The cached instance is shown wherever the user appears in chat.
		this.client.users.get(this.id)?.update(this.data);

		if (previous.login !== this.data.login) {
			log.info(`Username changed from ${previous.login} to ${this.data.login}`);
		}
	}

	#toFollowed(data: FollowedData): Followed[] {
		return data.map((followed) => ({
			user: this.client.users.from(followed),
			stream: followed.stream
				? Stream.from(followed.id, followed.stream, followed.channel)
				: null,
		}));
	}

	async #loadWhispers() {
		const threads = await this.client.paginate(
			whispersQuery,
			{},
			(data) => data.currentUser?.whisperThreads,
		);

		for (const thread of threads) {
			const other = thread.participants.find((user) => user && user.id !== this.id);

			if (!other) {
				continue;
			}

			const sender = this.client.users.from(other);

			const whisper = this.whispers.getOrInsertComputed(
				sender.id,
				() => new Whisper(this.client, thread.id, sender),
			);

			whisper.sync(thread);
		}
	}

	async #fetchProviderSets(provider: EmoteProvider, signal: AbortSignal) {
		const sets = (await provider.userSets?.(this, { signal })) ?? [];

		if (signal.aborted) {
			return;
		}

		for (const set of sets) {
			this.emoteSets.set(set.id, {
				id: set.id,
				provider: provider.name,
				name: set.name,
				owner: this,
				global: true,
				emotes: set.emotes.map((emote) => fromProvider(emote, provider.name)),
			});
		}
	}

	#pruneProviderSets() {
		for (const [name, entry] of this.#providerSets) {
			if (emoteProviders.get(name)?.enabled()) {
				continue;
			}

			entry.request.abort();
			this.#providerSets.delete(name);

			for (const [id, set] of this.emoteSets) {
				if (set.provider === name) {
					this.emoteSets.delete(id);
				}
			}
		}
	}

	async #fetchTwitchEmotes() {
		const result = await this.client.gql(emoteSetsQuery, {
			id: this.id,
		});

		const emoteSets = (result.user?.emoteSets ?? [])
			.map((set) => {
				const first = set.emotes?.find((emote) => emote != null);
				const { name, order } = describeTwitchSet(first?.type, first?.subscriptionTier);

				return { set, name, order };
			})
			.toSorted((a, b) => a.order - b.order);

		for (const { set, name } of emoteSets) {
			let owner = set.owner;

			if (!owner) {
				// oxlint-disable-next-line no-await-in-loop
				owner = await this.client.users.fetch("twitch", { by: "login" });
			}

			this.emoteSets.set(set.id!, {
				id: set.id!,
				provider: "Twitch",
				name,
				owner: {
					id: owner.id,
					displayName: owner.displayName,
					avatarUrl: owner.avatarUrl!,
				},
				global: !set.owner,
				emotes:
					set.emotes
						?.filter((emote) => emote != null)
						.map((emote) => transformTwitchEmote(emote.id!, emote.text!)) ?? [],
			});
		}
	}
}
