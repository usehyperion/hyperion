import type { BadgeData, BadgeSet, Channel, EmoteData, LoadContext } from "@usehyperion/plugin";
import { Plugin } from "@usehyperion/plugin";

import Icon from "./Icon.svelte";
import logo from "./logo.svg";

export { default as package } from "../package.json" with { type: "json" };

const NAME = "BetterTTV";
const API = "https://api.betterttv.net/3";

interface BttvEmote {
	id: string;
	code: string;
	animated?: boolean;
	width?: number;
	height?: number;
}

interface BttvUser {
	channelEmotes: BttvEmote[];
	sharedEmotes: BttvEmote[];
}

interface BttvBadgeOwner {
	providerId: string;
	badge: {
		type: number;
		description: string;
		svg: string;
	};
}

function toEmote(emote: BttvEmote): EmoteData {
	const width = emote.width ?? 28;
	const height = emote.height ?? 28;

	return {
		id: emote.id,
		name: emote.code,
		displayName: emote.code,
		width,
		height,
		displayWidth: width,
		displayHeight: height,
		srcset: [1, 2, 3].map((n) => `https://cdn.betterttv.net/emote/${emote.id}/${n}x ${n}x`),
		// The CDN has no still images for emotes that aren't animated.
		staticSrcset: emote.animated
			? [1, 2, 3].map(
					(n) => `https://cdn.betterttv.net/emote/${emote.id}/static/${n}x.webp ${n}x`,
				)
			: undefined,
	};
}

export default class Bttv extends Plugin.withSettings({
	emotes: {
		type: "switch",
		label: "Enable emotes",
		description: "Show and autocomplete emotes from BetterTTV.",
		default: true,
	},
	badges: {
		type: "switch",
		label: "Enable badges",
		description: "Show badges from BetterTTV.",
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
		const emotes = await this.http.json<BttvEmote[]>(`${API}/cached/emotes/global`, {
			signal,
		});

		return emotes.map(toEmote);
	}

	async #channelEmotes(channel: Channel, { signal }: LoadContext) {
		const user = await this.http.json<BttvUser | null>(
			`${API}/cached/users/twitch/${channel.id}`,
			{ notFound: null, signal },
		);

		return user ? [...user.channelEmotes, ...user.sharedEmotes].map(toEmote) : [];
	}

	async #badges({ signal }: LoadContext): Promise<BadgeSet> {
		const owners = await this.http.json<BttvBadgeOwner[]>(`${API}/cached/badges`, { signal });

		const badges = new Map<string, BadgeData>();
		const users: Record<string, string[]> = {};

		for (const { providerId, badge } of owners) {
			const version = badge.type.toString();

			if (!badges.has(version)) {
				badges.set(version, {
					version,
					title: badge.description,
					imageUrl: badge.svg,
				});
			}

			(users[version] ??= []).push(providerId);
		}

		return { badges: [...badges.values()], users };
	}
}
