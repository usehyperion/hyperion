import type { BadgeData, BadgeSet, Channel, EmoteData, LoadContext } from "@usehyperion/plugin";
import { Plugin } from "@usehyperion/plugin";

import Icon from "./Icon.svelte";
import logo from "./logo.svg";

export { default as package } from "../package.json" with { type: "json" };

const NAME = "FrankerFaceZ";
const API = "https://api.frankerfacez.com/v1";

const GLOBAL_SET = 3;

// Twitch already has a bot badge so we don't need the FFZ one
const BOT_BADGE = 2;

interface FfzEmote {
	id: number;
	name: string;
	height: number;
	width: number;
	urls: Record<number, string>;
}

interface FfzEmoteSet {
	emoticons: FfzEmote[];
}

interface GlobalSets {
	sets: Record<number, FfzEmoteSet>;
}

interface Room {
	room: { set: number };
	sets: Record<number, FfzEmoteSet>;
}

interface FfzBadge {
	id: number;
	title: string;
	color: string;
	urls: Record<string, string>;
}

interface Badges {
	badges: FfzBadge[];
	users: Record<string, number[]>;
}

function toEmote(emote: FfzEmote): EmoteData {
	return {
		id: emote.id.toString(),
		name: emote.name,
		displayName: emote.name,
		width: emote.width,
		height: emote.height,
		displayWidth: emote.width,
		displayHeight: emote.height,
		srcset: Object.entries(emote.urls).map(([n, url]) => `${url} ${n}x`),
	};
}

export default class Ffz extends Plugin.withSettings({
	emotes: {
		type: "switch",
		label: "Enable emotes",
		description: "Show and autocomplete emotes from FrankerFaceZ.",
		default: true,
	},
	badges: {
		type: "switch",
		label: "Enable badges",
		description: "Show badges from FrankerFaceZ.",
		default: true,
	},
}) {
	public onload() {
		this.emotes.provide({
			name: NAME,
			icon: Icon,
			logo,
			enabled: () => this.settings.emotes,
			global: (load) => this.#globalEmotes(load),
			channel: (channel, load) => this.#channelEmotes(channel, load),
		});

		this.badges.provide({
			name: NAME,
			enabled: () => this.settings.badges,
			load: (load) => this.#badges(load),
		});
	}

	async #globalEmotes({ signal }: LoadContext) {
		const data = await this.http.json<GlobalSets>(`${API}/set/global`, { signal });
		return data.sets[GLOBAL_SET].emoticons.map(toEmote);
	}

	async #channelEmotes(channel: Channel, { signal }: LoadContext) {
		const data = await this.http.json<Room | null>(`${API}/room/id/${channel.id}`, {
			notFound: null,
			signal,
		});

		return data?.sets[data.room.set].emoticons.map(toEmote) ?? [];
	}

	async #badges({ signal }: LoadContext): Promise<BadgeSet> {
		const data = await this.http.json<Badges>(`${API}/badges/ids`, { signal });

		const badges: BadgeData[] = data.badges
			.filter((badge) => badge.id !== BOT_BADGE)
			.map((badge) => ({
				version: badge.id.toString(),
				title: badge.title,
				color: badge.color,
				imageUrl: badge.urls["4"],
			}));

		const users = Object.fromEntries(
			Object.entries(data.users).map(([version, ids]) => [
				version,
				ids.map((id) => id.toString()),
			]),
		);

		return { badges, users };
	}
}
