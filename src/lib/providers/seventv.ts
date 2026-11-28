/**
 * 7TV's emote and badge providers. These live in the app until 7TV becomes a
 * plugin, which needs its live events and cosmetics to move first.
 */
import SevenTvIcon from "~icons/logos/7tv";

import type { Emote } from "#lib/emotes.js";
import type { ActiveEmoteSet } from "#lib/graphql/7tv.js";
import type { Channel } from "#lib/models/channel.svelte.js";
import type { EmoteSourceContext } from "#lib/plugins/registry.js";

import * as cache from "#lib/cache.js";
import { transformGql7tvEmote } from "#lib/emotes.js";
import {
	activeEmoteSetQuery,
	execute7tvQuery,
	globalEmoteSetQuery,
	globalEmoteSetVersionQuery,
} from "#lib/graphql/7tv.js";
import { log } from "#lib/log.js";
import { BADGE_SETS } from "#lib/models/badge.js";
import { registerBadgeProvider, registerEmoteProvider } from "#lib/plugins/registry.js";
import { settings } from "#lib/settings.js";

import logo from "../../assets/logos/7tv.svg";

export const SEVENTV = "7TV";

interface SetVersion {
	setId: string;
	updatedAt: string;
}

interface VersionedEmotes {
	emotes: Emote[];
	version: SetVersion | null;
}

export function registerSeventv() {
	const emotes = registerEmoteProvider({
		name: SEVENTV,
		icon: SevenTvIcon,
		logo,
		enabled: () => settings.state["chat.emotes.seventv"],
		// Cached by set version rather than age, see loadVersioned.
		cache: false,
		global: (_, ctx) => loadVersioned(ctx, fetchGlobal, fetchGlobalVersion, () => true),
		channel: (channel, ctx) =>
			loadVersioned(
				ctx,
				async (signal) => {
					const set = await fetchActiveSet(channel, true, signal);

					return {
						emotes: set?.emotes.items.map(toEmote) ?? [],
						version: set && { setId: set.id, updatedAt: set.updatedAt },
					};
				},
				async (signal) => {
					const set = await fetchActiveSet(channel, false, signal);
					return set && { setId: set.id, updatedAt: set.updatedAt };
				},
				// Unknown until the channel's 7TV user has been resolved, which
				// happens while revalidating on launch.
				(setId) => channel.seventvId === null || setId === channel.emoteSetId,
			),
	});

	// Badges come from live events rather than a load.
	const badges = registerBadgeProvider({
		setId: BADGE_SETS.seventv,
		name: SEVENTV,
		enabled: () => settings.state["chat.badges.seventv"],
	});

	return () => {
		emotes();
		badges();
	};
}

function toEmote(item: { emote: Parameters<typeof transformGql7tvEmote>[0]; alias?: string }) {
	return transformGql7tvEmote(item.emote, item.alias);
}

async function fetchGlobal(signal: AbortSignal): Promise<VersionedEmotes> {
	const { emoteSets } = await execute7tvQuery(globalEmoteSetQuery, undefined, { signal });
	const set = emoteSets.global!;

	return {
		emotes: set.emotes.items.map(toEmote),
		version: { setId: set.id, updatedAt: set.updatedAt },
	};
}

async function fetchGlobalVersion(signal: AbortSignal) {
	const { emoteSets } = await execute7tvQuery(globalEmoteSetVersionQuery, undefined, {
		signal,
	});
	const set = emoteSets.global;

	return set ? { setId: set.id, updatedAt: set.updatedAt } : null;
}

/**
 * Resolves the channel's 7TV user and active emote set, following them.
 */
export async function fetchActiveSet(
	channel: Channel,
	details: true,
	signal?: AbortSignal,
): Promise<ActiveEmoteSet | null>;
export async function fetchActiveSet(
	channel: Channel,
	details: false,
	signal?: AbortSignal,
): Promise<ActiveEmoteSet<false> | null>;
export async function fetchActiveSet(
	channel: Channel,
	details: boolean,
	signal?: AbortSignal,
): Promise<ActiveEmoteSet<boolean> | null> {
	const { users } = await execute7tvQuery(
		activeEmoteSetQuery,
		{ id: channel.id, details },
		{ signal },
	);

	const user = users.userByConnection;
	const set = user?.style.activeEmoteSet ?? null;

	await channel.setSeventv(user?.id ?? null, set?.id ?? null);

	return set;
}

/**
 * Returns cached emotes immediately and checks whether their set has changed
 * since in the background, applying the new emotes if it has.
 */
async function loadVersioned(
	ctx: EmoteSourceContext,
	fetchSet: (signal: AbortSignal) => Promise<VersionedEmotes>,
	fetchVersion: (signal: AbortSignal) => Promise<SetVersion | null>,
	isCurrent: (setId: string | null) => boolean,
) {
	const { key, signal } = ctx;
	const entry = ctx.force ? null : await cache.get<VersionedEmotes>(key);

	if (entry && isCurrent(entry.version?.setId ?? null)) {
		log.debug(`Cache hit for ${key}, revalidating`);

		revalidate(ctx, entry.version, fetchSet, fetchVersion).catch((error) => {
			if (!signal.aborted) {
				log.warn(`Failed to revalidate ${key}`, error);
			}
		});

		return entry.emotes;
	}

	log.debug(`Cache miss for ${key}`);

	const fetched = await fetchSet(signal);
	cache.set(key, fetched);

	return fetched.emotes;
}

async function revalidate(
	ctx: EmoteSourceContext,
	cached: SetVersion | null,
	fetchSet: (signal: AbortSignal) => Promise<VersionedEmotes>,
	fetchVersion: (signal: AbortSignal) => Promise<SetVersion | null>,
) {
	const { key, signal } = ctx;
	const version = await fetchVersion(signal);

	if (version?.setId === cached?.setId && version?.updatedAt === cached?.updatedAt) {
		log.debug(`Cache for ${key} is up to date`);
		return;
	}

	log.debug(`Cache for ${key} is outdated, refetching`);

	const fetched = await fetchSet(signal);
	cache.set(key, fetched);

	ctx.update(fetched.emotes);
}
