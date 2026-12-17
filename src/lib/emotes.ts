import type { EmoteData } from "@usehyperion/plugin";
import type { Emote } from "@usehyperion/types";
import type { Component } from "svelte";
import TwitchIcon from "~icons/logos/twitch";

import type { User } from "./models/user.svelte";
import type { EmoteProvider } from "./plugins/registry";
import { emoteProviders } from "./plugins/registry";
import { settings } from "./settings";

export type { Emote };

export interface EmoteSet {
	readonly id: string;
	readonly provider: string;
	readonly name: string;
	readonly owner: Pick<User, "id" | "displayName" | "avatarUrl">;
	readonly emotes: Emote[];
	readonly global?: boolean;
}

export interface EmoteGroup {
	readonly id: string;
	readonly owner: EmoteSet["owner"];
	readonly sets: EmoteSet[];
}

export function groupEmoteSets(sets: Iterable<EmoteSet>): EmoteGroup[] {
	const groups = new Map<string, { owner: EmoteSet["owner"]; sets: Map<string, EmoteSet> }>();

	for (const set of sets) {
		const id = `${set.provider}:${set.owner.id}`;
		const group = groups.getOrInsertComputed(id, () => ({
			owner: set.owner,
			sets: new Map(),
		}));

		// Copied so that merging same-named sets doesn't change the provider's set.
		const merged = group.sets.getOrInsertComputed(set.name, () => ({
			...set,
			emotes: [],
		}));

		merged.emotes.push(...set.emotes);
	}

	return groups
		.entries()
		.map(([id, group]) => ({
			id,
			owner: group.owner,
			sets: [...group.sets.values()],
		}))
		.toArray();
}

const TWITCH_SET_TYPES: Record<string, { name: string; order: number }> = {
	FOLLOWER: { name: "Follower", order: 0 },
	SUBSCRIPTIONS: { name: "Subscriber", order: 1 },
	BITS_BADGE_TIERS: { name: "Bits Rewards", order: 2 },
	CHANNEL_POINTS: { name: "Channel Points", order: 3 },
	HYPE_TRAIN: { name: "Hype Train", order: 4 },
	LIMITED_TIME: { name: "Limited Time", order: 5 },
	ARCHIVE: { name: "Archive", order: 6 },
	GLOBALS: { name: "Global", order: 7 },
	SMILIES: { name: "Smilies", order: 8 },
	PRIME: { name: "Prime", order: 9 },
	TURBO: { name: "Turbo", order: 10 },
	TWO_FACTOR: { name: "Two-Factor", order: 11 },
	MEGA_COMMERCE: { name: "Mega Commerce", order: 12 },
};

const SUBSCRIPTION_TIERS: Record<string, number> = {
	TIER_1: 1,
	TIER_2: 2,
	TIER_3: 3,
};

export function describeTwitchSet(
	type: string | null | undefined,
	tier: string | null | undefined,
): { name: string; order: number } {
	const known = type ? TWITCH_SET_TYPES[type] : undefined;

	if (!known) {
		return {
			name: "Other",
			order: Number.MAX_SAFE_INTEGER,
		};
	}

	const tierNumber = tier ? SUBSCRIPTION_TIERS[tier] : undefined;

	if (type === "SUBSCRIPTIONS" && tierNumber) {
		// Tiers sort among themselves after the base subscriber order.
		return {
			name: `Tier ${tierNumber}`,
			order: known.order + tierNumber / 10,
		};
	}

	return known;
}

/**
 * An emote from a provider, attributed to it. Copies the emote since providers may keep using the
 * objects they returned.
 */
export function fromProvider(emote: EmoteData, provider: string): Emote {
	return { ...emote, provider };
}

export function providerIcon(provider: string): Component | undefined {
	return provider === "Twitch" ? TwitchIcon : emoteProviders.get(provider)?.icon;
}

type SetMeta = Omit<EmoteSet, "provider" | "emotes">;

/**
 * Groups emotes into a set per registered provider, in registration order.
 */
export function toProviderSets(
	emotes: Iterable<Emote>,
	meta: (provider: EmoteProvider) => SetMeta,
): EmoteSet[] {
	const groups = Map.groupBy(emotes, (emote) => emote.provider);
	const sets: EmoteSet[] = [];

	for (const provider of emoteProviders.values()) {
		const group = groups.get(provider.name);

		if (!group?.length) {
			continue;
		}

		sets.push({
			provider: provider.name,
			emotes: group,
			...meta(provider),
		});
	}

	return sets;
}

export function globalSetMeta(provider: EmoteProvider): SetMeta {
	const id = `global:${provider.name}`;

	return {
		id,
		name: "Global",
		owner: {
			id,
			displayName: `${provider.name} Global`,
			avatarUrl: provider.logo,
		},
		global: true,
	};
}

interface EmoteSource {
	url: string;
	density: string;
}

export function emoteSrcset(emote: Pick<Emote, "srcset" | "staticSrcset">) {
	if (settings.state["chat.emotes.animated"]) {
		return emote.srcset;
	}

	return emote.staticSrcset ?? emote.srcset;
}

/**
 * Splits an emote's {@linkcode emoteSrcset} into its candidate urls and their pixel densities.
 */
export function emoteSources(emote: Pick<Emote, "srcset" | "staticSrcset">): EmoteSource[] {
	return emoteSrcset(emote).map((candidate) => {
		const [url, density] = candidate.split(" ");
		return { url, density };
	});
}

export function transformTwitchEmote(id: string, name: string): Emote {
	return {
		provider: "Twitch",
		id,
		name,
		displayName: name,
		width: 56,
		height: 56,
		// Twitch serves emotes at 28px for 1.0.
		displayWidth: 28,
		displayHeight: 28,
		srcset: twitchSrcset(id, "default"),
		staticSrcset: twitchSrcset(id, "static"),
	};
}

function twitchSrcset(id: string, format: "default" | "static") {
	return [1, 2, 3].map(
		(density) =>
			`https://static-cdn.jtvnw.net/emoticons/v2/${id}/${format}/dark/${density}.0 ${density}x`,
	);
}
