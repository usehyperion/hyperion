import type { Emote } from "@usehyperion/plugin";
import type { Component } from "svelte";

import TwitchIcon from "~icons/logos/twitch";

import type { Emote as SevenTvEmote } from "./graphql/7tv";
import type { User } from "./models/user.svelte";
import type { EmoteProvider as RegisteredProvider } from "./plugins/registry";
import type { EmoteChange } from "./seventv";

import { emoteProviders } from "./plugins/registry";
import { sevenTvFileUrl } from "./seventv";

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

interface SevenTvImage {
	url: string;
	format: string;
	width: number;
	height: number;
	scale: number;
}

export function transform7tvEmote(
	emote: { id: string; name: string; alias?: string; zeroWidth: boolean },
	images: SevenTvImage[],
): Emote {
	const format = ["webp", "gif", "png"].find((f) => images.some((img) => img.format === f));

	const candidates = images
		.filter((img) => img.format === format)
		.toSorted((a, b) => b.width - a.width);

	const largest = candidates.at(0);
	const scale = largest?.scale || 1;
	const alias = emote.alias && emote.alias !== emote.name ? emote.alias : undefined;

	return {
		provider: "7TV",
		id: emote.id,
		name: emote.name,
		alias,
		displayName: alias ?? emote.name,
		width: largest?.width ?? 28,
		height: largest?.height ?? 28,
		displayWidth: (largest?.width ?? 28) / scale,
		displayHeight: (largest?.height ?? 28) / scale,
		srcset: candidates.map((img) => `${img.url} ${img.scale}x`),
		zeroWidth: emote.zeroWidth,
	};
}

export function transformGql7tvEmote(emote: SevenTvEmote, alias?: string): Emote {
	return transform7tvEmote(
		{
			id: emote.id,
			name: emote.defaultName,
			alias,
			zeroWidth: emote.flags.defaultZeroWidth,
		},
		emote.images
			.filter((img) => !img.url.includes("static"))
			.map((img) => ({
				url: img.url,
				format: img.mime.split("/").at(-1) ?? "",
				width: img.width,
				height: img.height,
				scale: img.scale,
			})),
	);
}

const ZERO_WIDTH_FLAG = 256;

export function transformEvent7tvEmote(emote: EmoteChange): Emote {
	const { host } = emote.data;

	return transform7tvEmote(
		{
			id: emote.id,
			name: emote.data.name,
			alias: emote.name,
			zeroWidth: (emote.data.flags & ZERO_WIDTH_FLAG) === ZERO_WIDTH_FLAG,
		},
		host.files.map((file) => ({
			url: sevenTvFileUrl(host, file),
			format: file.format.toLowerCase(),
			width: file.width,
			height: file.height,
			scale: Number(file.name[0]) || 1,
		})),
	);
}
