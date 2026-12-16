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
	 * The users participating in the Stream Together session if there is one active. Always empty
	 * while offline.
	 */
	public readonly guests = new SvelteMap<string, Guest>();

	/**
	 * The image the channel shows while it's offline; `null` if it hasn't set one.
	 */
	public offlineImageUrl = $state<string | null>(null);

	public loaded = $state(true);

	public live = $state(false);
	public title = $state("Untitled");

	/**
	 * `null` if the channel hasn't set a category.
	 */
	public game = $state<Game | null>(null);

	/**
	 * The date the current stream started; `null` if the channel is offline.
	 */
	public startedAt = $state<Date | null>(null);

	/**
	 * The date the channel was last seen live; `null` if the channel has never been live.
	 */
	public lastSeenAt = $state<Date | null>(null);

	/**
	 * Always empty while offline.
	 */
	public tags = $state<string[]>([]);

	/**
	 * A preview of the stream. Always `null` while offline.
	 */
	public thumbnailUrl = $state<string | null>(null);

	/**
	 * Always `0` while offline.
	 */
	public viewers = $state(0);

	public constructor(
		public readonly channelId: string,
		data: StreamSource,
	) {
		this.update(data);
	}

	public update(data: StreamSource) {
		const { stream, broadcastSettings: settings } = data;

		const game = stream ? stream.game : settings?.game;

		this.loaded = true;
		this.live = !!stream;
		this.title = (stream ? stream.title : settings?.title) || "Untitled";
		this.game = game ? { slug: game.slug ?? "", name: game.displayName } : null;
		this.startedAt = stream?.createdAt ? new Date(stream.createdAt) : null;
		this.lastSeenAt = data.lastBroadcast?.seenAt ? new Date(data.lastBroadcast.seenAt) : null;
		this.tags = stream?.freeformTags?.flatMap((tag) => (tag.name ? [tag.name] : [])) ?? [];
		this.thumbnailUrl = stream?.previewImageURL ?? null;
		this.offlineImageUrl = data.offlineImageURL || null;
		this.viewers = stream?.viewersCount ?? 0;

		this.guests.clear();

		for (const { user } of data.channel?.guestStarSessionCall?.guests ?? []) {
			if (user.id !== this.channelId) {
				this.guests.set(user.id, {
					...user,
					viewers: user.stream?.viewersCount ?? null,
				});
			}
		}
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
