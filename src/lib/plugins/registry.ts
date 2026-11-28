import type { BadgeSet, Dispose, EmoteData } from "@usehyperion/plugin";
import type { Component } from "svelte";
import { SvelteMap } from "svelte/reactivity";

import type { Channel } from "#lib/models/channel.svelte.js";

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

/**
 * The registered emote providers keyed by name.
 */
export const emoteProviders = new SvelteMap<string, EmoteProvider>();

/**
 * The registered badge providers keyed by set id.
 */
export const badgeProviders = new SvelteMap<string, BadgeProvider>();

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
	return register(emoteProviders, provider.name, provider, "emote provider");
}

export function registerBadgeProvider(provider: BadgeProvider) {
	return register(badgeProviders, provider.setId, provider, "badge provider");
}
