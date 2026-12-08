import type {
	BadgeProviderOptions,
	ChannelEvents,
	Dispose,
	EmbedProps,
	EmoteProviderOptions,
} from "@usehyperion/plugin";
import type { Component } from "svelte";
import { SvelteMap, SvelteSet } from "svelte/reactivity";

import { Emitter } from "#lib/util/emitter.js";

/**
 * A plugin's emote provider with its defaults applied and its synchronous
 * callbacks guarded against throwing.
 */
export interface EmoteProvider extends EmoteProviderOptions {
	readonly enabled: () => boolean;
	readonly fresh: number | false;
}

export interface BadgeProvider extends BadgeProviderOptions {
	/**
	 * The id of the plugin, which the provider's badges are keyed under.
	 */
	readonly setId: string;
	readonly enabled: () => boolean;
}

export interface EmbedProvider {
	match(url: URL): unknown;

	// The data the component gets is whatever its own match returned.
	// oxlint-disable-next-line typescript/no-explicit-any
	readonly component: Component<EmbedProps<any>>;
}

export type UserDecorator = (userId: string) => string | undefined;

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

/**
 * Events in the channels that the current user joins.
 */
export const channelEvents = new Emitter<ChannelEvents>();

/**
 * Adds a value under a key that must not be taken yet.
 */
export function register<T>(map: SvelteMap<string, T>, key: string, value: T): Dispose {
	if (map.has(key)) {
		throw new Error(`"${key}" is already registered`);
	}

	map.set(key, value);

	return () => {
		if (map.get(key) === value) {
			map.delete(key);
		}
	};
}

export function add<T>(set: Set<T>, value: T): Dispose {
	set.add(value);
	return () => set.delete(value);
}
