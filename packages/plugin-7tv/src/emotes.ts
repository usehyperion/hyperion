import type { EmoteData } from "@usehyperion/plugin";

import type { Emote, EmoteSet } from "./gql";
import type { EmoteChange } from "./types";

import { fileUrl } from "./types";

const ZERO_WIDTH_FLAG = 256;

interface Image {
	url: string;
	format: string;
	width: number;
	height: number;
	scale: number;
}

function toEmote(
	emote: { id: string; name: string; alias?: string | null; zeroWidth: boolean },
	images: Image[],
): EmoteData {
	const format = ["webp", "gif", "png"].find((f) => images.some((img) => img.format === f));

	const candidates = images
		.filter((img) => img.format === format)
		.toSorted((a, b) => b.width - a.width);

	const largest = candidates.at(0);
	const scale = largest?.scale || 1;
	const alias = emote.alias && emote.alias !== emote.name ? emote.alias : undefined;

	return {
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

/**
 * A copy of the emote typed as the given name, so messages that already show
 * the emote keep its old name.
 */
export function rename<T extends EmoteData>(emote: T, name: string): T {
	return {
		...emote,
		alias: name === emote.name ? undefined : name,
		displayName: name,
	};
}

/**
 * Converts an emote from the GraphQL API.
 */
export function fromGql(emote: Emote, alias?: string | null): EmoteData {
	return toEmote(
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

export function fromGqlSet(emotes: EmoteSet["emotes"]) {
	return emotes.items.map((item) => fromGql(item.emote, item.alias));
}

/**
 * Converts an emote from a live event.
 */
export function fromEvent(emote: EmoteChange): EmoteData {
	const { host } = emote.data;

	return toEmote(
		{
			id: emote.id,
			name: emote.data.name,
			alias: emote.name,
			zeroWidth: (emote.data.flags & ZERO_WIDTH_FLAG) === ZERO_WIDTH_FLAG,
		},
		host.files.map((file) => ({
			url: fileUrl(host, file),
			format: file.format.toLowerCase(),
			width: file.width,
			height: file.height,
			scale: Number(file.name[0]) || 1,
		})),
	);
}
