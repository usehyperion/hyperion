import type { EmoteData } from "@usehyperion/plugin";
import type { Emote } from "@usehyperion/types";
import type { Component } from "svelte";

import TwitchIcon from "~icons/logos/twitch";

import type { User } from "./models/user.svelte";
import type { EmoteProvider as RegisteredProvider } from "./plugins/registry";

import { emoteProviders } from "./plugins/registry";

/**
 * The name of the provider an emote is from: `Twitch` or a registered
 * provider.
 */
export type EmoteProvider = string;

export type { Emote };

export interface EmoteSet {
	readonly id: string;
	readonly provider: EmoteProvider;
	readonly name: string;
	readonly owner: Pick<User, "id" | "displayName" | "avatarUrl">;
	readonly emotes: Emote[];

	/**
	 * Whether the emote set can be used in any channel.
	 */
	readonly global?: boolean;
}

/**
 * An emote from a provider, attributed to it. Copies the emote since providers
 * may keep using the objects they returned.
 */
export function fromProvider(emote: EmoteData, provider: string): Emote {
	return { ...emote, provider };
}

export function providerIcon(provider: EmoteProvider): Component | undefined {
	return provider === "Twitch" ? TwitchIcon : emoteProviders.get(provider)?.icon;
}

type SetMeta = Omit<EmoteSet, "provider" | "emotes">;

/**
 * Groups emotes into a set per registered provider, in registration order.
 */
export function toProviderSets(
	emotes: Iterable<Emote>,
	meta: (provider: RegisteredProvider) => SetMeta,
): EmoteSet[] {
	const groups = Map.groupBy(emotes, (emote) => emote.provider);
	const sets: EmoteSet[] = [];

	for (const provider of emoteProviders.values()) {
		const group = groups.get(provider.name);
		if (!group?.length) continue;

		sets.push({
			provider: provider.name,
			emotes: group,
			...meta(provider),
		});
	}

	return sets;
}

export function globalSetMeta(provider: RegisteredProvider): SetMeta {
	const id = `global:${provider.name}`;

	return {
		id,
		name: `Global: ${provider.name}`,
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

/**
 * Splits an emote's {@linkcode Emote.srcset} into its candidate urls and the
 * pixel densities they're for.
 */
export function emoteSources(emote: Pick<Emote, "srcset">): EmoteSource[] {
	return emote.srcset.map((candidate) => {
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
		srcset: [1, 2, 3].map(
			(density) =>
				`https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/${density}.0 ${density}x`,
		),
	};
}
