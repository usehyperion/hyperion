import type { BadgeSet, Dispose, EmbedProps, EmoteData, EmoteSetData } from "@usehyperion/plugin";
import type { Component } from "svelte";
import { SvelteMap, SvelteSet } from "svelte/reactivity";

import type { Channel } from "#lib/models/channel.svelte.js";
import type { User } from "#lib/models/user.svelte.js";

import { log } from "#lib/log.js";

export interface EmoteSourceContext {
	readonly signal: AbortSignal;
	readonly force: boolean;

	/**
	 * The cache key of the emotes being loaded.
	 */
	readonly key: string;

	/**
	 * Replaces the emotes with newer ones, e.g. after revalidating. Returns
	 * whether they were applied, which they aren't once the load is aborted.
	 */
	update(emotes: EmoteData[]): boolean;
}

export type EmoteSource<S> = (scope: S, ctx: EmoteSourceContext) => Promise<EmoteData[]>;

export interface EmoteProvider {
	readonly name: string;
	readonly icon: Component;
	readonly logo: string;
	enabled(): boolean;
	readonly global?: EmoteSource<null>;
	readonly channel?: EmoteSource<Channel>;
	readonly personal?: (userId: string, name: string) => EmoteData | undefined;
	readonly userSets?: (user: User, signal: AbortSignal) => Promise<EmoteSetData[]>;

	/**
	 * How long loaded emotes are cached for, or `false` if the provider
	 * caches them itself.
	 */
	readonly cache: { fresh: number } | false;
}

export interface BadgeProvider {
	/**
	 * The set the provider's badges belong to.
	 */
	readonly setId: string;
	readonly name: string;
	enabled(): boolean;

	/**
	 * Loads the provider's badges. Providers without one add their badges
	 * some other way, e.g. from live events.
	 */
	readonly load?: (signal: AbortSignal) => Promise<BadgeSet>;
}

export interface EmbedProvider {
	readonly pluginId: string;
	match(url: URL): unknown;

	// The data the component gets is whatever its own match returned.
	// oxlint-disable-next-line typescript/no-explicit-any
	readonly component: Component<EmbedProps<any>>;
}

export type UserDecorator = (userId: string) => string | undefined;

type ChannelEvent = "join" | "leave" | "messageSent";
type ChannelListener = (channel: Channel) => void;

/**
 * The registered emote providers keyed by name.
 */
export const emoteProviders = new SvelteMap<string, EmoteProvider>();

/**
 * The registered badge providers keyed by set id.
 */
export const badgeProviders = new SvelteMap<string, BadgeProvider>();

/**
 * The registered embed providers in the order they're tried.
 */
export const embedProviders = new SvelteSet<EmbedProvider>();

/**
 * Styles for usernames in the order they're tried.
 */
export const userDecorators = new SvelteSet<UserDecorator>();

const channelListeners: Record<ChannelEvent, Set<ChannelListener>> = {
	join: new Set(),
	leave: new Set(),
	messageSent: new Set(),
};

const RESERVED_EMOTE_PROVIDERS = new Set(["Twitch"]);
const RESERVED_BADGE_SETS = new Set(["twitch"]);

function register<T>(map: SvelteMap<string, T>, key: string, value: T, kind: string): Dispose {
	if (map.has(key)) {
		throw new Error(`A ${kind} named "${key}" is already registered`);
	}

	map.set(key, value);

	return () => {
		if (map.get(key) === value) {
			map.delete(key);
		}
	};
}

export function registerEmoteProvider(provider: EmoteProvider) {
	if (RESERVED_EMOTE_PROVIDERS.has(provider.name)) {
		throw new Error(`The emote provider name "${provider.name}" is reserved`);
	}

	return register(emoteProviders, provider.name, provider, "emote provider");
}

export function registerBadgeProvider(provider: BadgeProvider) {
	if (RESERVED_BADGE_SETS.has(provider.setId)) {
		throw new Error(`The badge set "${provider.setId}" is reserved`);
	}

	return register(badgeProviders, provider.setId, provider, "badge provider");
}

function add<T>(set: Set<T>, value: T): Dispose {
	set.add(value);
	return () => set.delete(value);
}

export function registerEmbedProvider(provider: EmbedProvider) {
	return add(embedProviders, provider);
}

export function registerUserDecorator(decorator: UserDecorator) {
	return add(userDecorators, decorator);
}

export function onChannel(event: ChannelEvent, listener: ChannelListener) {
	return add(channelListeners[event], listener);
}

export function emitChannel(event: ChannelEvent, channel: Channel) {
	for (const listener of channelListeners[event]) {
		try {
			listener(channel);
		} catch (error) {
			log.error(`A ${event} listener failed in ${channel.user.username}`, error);
		}
	}
}
