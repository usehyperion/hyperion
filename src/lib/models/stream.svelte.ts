import { SvelteMap } from "svelte/reactivity";

import type {
	Stream as ApiStream,
	BroadcastDetails,
	GuestStarDetails,
} from "#lib/graphql/twitch.ts";

export interface Game {
	slug: string;
	name: string;
}

export interface Guest {
	id: string;
	color: string | null;
	username: string;
	displayName: string;
	avatarUrl: string | null;
	viewers: number | null;
}

export interface StreamSource extends Partial<BroadcastDetails> {
	stream?: ApiStream | null;
	channel?: GuestStarDetails | null;
}

export class Stream {
	/**
	 * Creates a placeholder stream for a channel that hasn't been loaded yet.
	 */
	public static empty(channelId: string) {
		const stream = new Stream(channelId, {});
		stream.loaded = false;

		return stream;
	}

	/**
	 * Creates a stream along with the guests of its Stream Together session if one is active.
	 */
	public static from(channelId: string, data: StreamSource) {
		const stream = new Stream(channelId, data);

		for (const { user } of data.channel?.guestStarSessionCall?.guests ?? []) {
			if (user.id === channelId) {
				continue;
			}

			stream.guests.set(user.id, {
				...user,
				viewers: user.stream?.viewersCount ?? null,
			});
		}

		return stream;
	}

	/**
	 * The image the channel shows while it's offline; `null` if it hasn't set one.
	 */
	public readonly offlineImageUrl: string | null;

	/**
	 * The users participating in the Stream Together session if there is one active. Always empty
	 * while offline.
	 */
	public readonly guests = new SvelteMap<string, Guest>();

	public loaded = $state(true);

	public live: boolean;
	public title: string;

	/**
	 * `null` if the channel hasn't set a category.
	 */
	public game: Game | null;

	/**
	 * The date the current stream started, or the most recent one while offline; `null` if the
	 * channel has never streamed.
	 */
	public startedAt: Date | null;

	/**
	 * Always empty while offline.
	 */
	public tags: string[];

	/**
	 * A preview of the stream. Always `null` while offline.
	 */
	public thumbnailUrl: string | null;

	/**
	 * Always `0` while offline.
	 */
	public viewers: number;

	private constructor(
		public readonly channelId: string,
		data: StreamSource,
	) {
		const { stream, broadcastSettings: settings } = data;

		const game = stream ? stream.game : settings?.game;
		const startedAt = stream?.createdAt ?? data.lastBroadcast?.startedAt;

		this.live = $state(!!stream);
		this.title = $state((stream ? stream.title : settings?.title) || "Untitled");
		this.game = $state(game ? { slug: game.slug ?? "", name: game.displayName } : null);
		this.startedAt = $state(startedAt ? new Date(startedAt) : null);

		this.tags = $state(
			stream?.freeformTags?.flatMap((tag) => (tag.name ? [tag.name] : [])) ?? [],
		);

		this.thumbnailUrl = $state(stream?.previewImageURL ?? null);
		this.offlineImageUrl = data.offlineImageURL || null;

		this.viewers = $state(stream?.viewersCount ?? 0);
	}

	/**
	 * Marks the stream as ended without waiting for Twitch to stop reporting it as live. The title
	 * and category carry over, as they stay set for the next stream.
	 */
	public end() {
		this.loaded = true;
		this.live = false;
		this.tags = [];
		this.thumbnailUrl = null;
		this.viewers = 0;
		this.guests.clear();
	}
}
