import { definePlugin, type BadgeData, type EmoteData } from "@usehyperion/plugin";

import Icon from "./Icon.svelte";
import logo from "./logo.svg";

const NAME = "BetterTTV";
const API = "https://api.betterttv.net/3";

interface BttvEmote {
	id: string;
	code: string;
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
	};
}

export default definePlugin({
	settings: {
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
	},
	setup(ctx) {
		ctx.emotes.provide({
			name: NAME,
			icon: Icon,
			logo,
			enabled: () => ctx.settings.emotes,
			async global({ signal }) {
				const emotes = await ctx.http.json<BttvEmote[]>(`${API}/cached/emotes/global`, {
					signal,
				});

				return emotes.map(toEmote);
			},
			async channel(channel, { signal }) {
				const user = await ctx.http.json<BttvUser | null>(
					`${API}/cached/users/twitch/${channel.id}`,
					{ notFound: null, signal },
				);

				return user ? [...user.channelEmotes, ...user.sharedEmotes].map(toEmote) : [];
			},
		});

		ctx.badges.provide({
			name: NAME,
			enabled: () => ctx.settings.badges,
			async load({ signal }) {
				const owners = await ctx.http.json<BttvBadgeOwner[]>(`${API}/cached/badges`, {
					signal,
				});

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
			},
		});
	},
});
