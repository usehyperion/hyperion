import { parse as parseTld } from "tldts";

import type { Emote } from "#lib/emotes.js";
import type { CheermoteTier } from "#lib/graphql/twitch.js";
import type { Emote as IrcEmote } from "#lib/twitch/irc.js";

import { app } from "#lib/app.svelte.js";
import { fromProvider, transformTwitchEmote } from "#lib/emotes.js";
import { emoteProviders } from "#lib/plugins/registry.js";

import type { User } from "../user.svelte";
import type { UserMessage } from "./user-message.svelte";

interface BaseNode {
	start: number;
	end: number;
	value: string;
	marked: boolean;
}

interface TextNode extends BaseNode {
	type: "text";
	data: string;
}

export interface LinkNode extends BaseNode {
	type: "link";
	data: {
		url: URL;
		tld: ReturnType<typeof parseTld>;
	};
}

export interface MentionNode extends BaseNode {
	type: "mention";
	data: {
		user: User | undefined;
	};
}

interface CheerNode extends BaseNode {
	type: "cheer";
	data: {
		prefix: string;
		bits: number;
		tier: CheermoteTier;
	};
}

interface EmoteNode extends BaseNode {
	type: "emote";
	data: {
		layers: Emote[];
		emote: Emote;
	};
}

export type Node = TextNode | LinkNode | MentionNode | CheerNode | EmoteNode;

export function parse(message: UserMessage): Node[] {
	const ircEmotes = [...message.emotes];

	// AutoMod flags the caught fragments themselves
	const caught = message.autoMod?.fragments ?? [];
	const fragments = caught.length > 0 ? caught : [{ text: message.text }];

	const nodes: Node[] = [];

	let offset = 0;

	for (const fragment of fragments) {
		const marked = fragment.automod !== undefined;

		for (const match of fragment.text.matchAll(/\S+|\s+/g)) {
			const start = offset + match.index;

			const base: BaseNode = {
				start,
				end: start + match[0].length,
				value: match[0],
				marked,
			};

			const node = classify(base, message, ircEmotes);
			if (node) nodes.push(node);
		}

		offset += fragment.text.length;
	}

	return fold(nodes);
}

function classify(base: BaseNode, message: UserMessage, ircEmotes: IrcEmote[]): Node | null {
	const part = base.value;

	if (/^\s/.test(part)) {
		return {
			...base,
			type: "text",
			data: part,
		};
	}

	if (/[.\u3002\uFF0E\uFF61]/.test(part)) {
		const url = URL.parse(`https://${part.replace(/^https?:\/\/|\.$/i, "")}`);
		const tld = url ? parseTld(url.hostname) : null;

		if (url && tld?.domain && tld.isIcann) {
			return {
				...base,
				type: "link",
				data: { url, tld },
			};
		}
	}

	if (/^@\w{4,24}$/.test(part)) {
		const viewer = message.channel.viewers.getByLogin(part.slice(1).toLowerCase());

		return {
			...base,
			type: "mention",
			data: { user: viewer?.user },
		};
	}

	const cheer = /^(.+?)\d+$/.exec(part);
	const cheermote = cheer && message.channel.cheermotes.get(cheer[1].toLowerCase());

	if (cheermote) {
		const amount = Number(part.slice(cheermote.prefix.length));
		if (amount <= 0) return null;

		let tier: CheermoteTier | undefined;

		for (const candidate of cheermote.tiers.toSorted((a, b) => b.bits - a.bits)) {
			if (amount >= candidate.bits) {
				tier = candidate;
				break;
			}
		}

		if (!tier) return null;

		return {
			...base,
			type: "cheer",
			data: {
				prefix: cheermote.prefix,
				bits: amount,
				tier,
			},
		};
	}

	const ircEmote = ircEmotes.find((e) => e.code === part);

	if (ircEmote) {
		ircEmotes.splice(ircEmotes.indexOf(ircEmote), 1);

		return {
			...base,
			type: "emote",
			data: {
				emote: transformTwitchEmote(ircEmote.id, ircEmote.code),
				layers: [],
			},
		};
	}

	// Priority: personal emotes -> global emotes -> channel emotes
	const emote =
		personalEmote(message.author.id, part) ??
		app.emotes.get(part) ??
		message.channel.emotes.get(part);

	if (emote) {
		return {
			...base,
			type: "emote",
			data: {
				emote,
				layers: [],
			},
		};
	}

	return {
		...base,
		type: "text",
		data: part,
	};
}

function fold(nodes: Node[]): Node[] {
	const merged: Node[] = [];

	for (const node of nodes) {
		if (node.type === "emote" && node.data.emote.zeroWidth) {
			const target = precedingEmote(merged);

			if (target) {
				target.data.layers.push(node.data.emote);
				continue;
			}
		}

		const prev = merged.at(-1);

		if (node.type === "text" && prev?.type === "text" && node.marked === prev.marked) {
			prev.end = node.end;
			prev.value += node.value;
			prev.data += node.data;
		} else {
			merged.push(node);
		}
	}

	return merged;
}

function precedingEmote(nodes: Node[]): EmoteNode | null {
	for (let i = nodes.length - 1; i >= 0; i--) {
		const node = nodes[i];
		if (node.type === "text" && !node.data.trim()) continue;

		return node.type === "emote" ? node : null;
	}

	return null;
}

function personalEmote(userId: string, name: string): Emote | undefined {
	for (const provider of emoteProviders.values()) {
		if (!provider.personal || !provider.enabled()) continue;

		const emote = provider.personal(userId, name);

		if (emote) {
			return fromProvider(emote, provider.name);
		}
	}

	return undefined;
}
