import type { Token, TokenCodec, TokenInputValue } from "@ui-sdk/core/token-input";

import type { Emote } from "../emotes";
import type { Chat } from "../models/chat.svelte";

import { app } from "../app.svelte";

export function findEmote(chat: Chat, name: string): Emote | undefined {
	return (
		app.user?.ownEmotes.find((emote) => emote.name === name) ??
		app.emotes.get(name) ??
		chat.channel.emotes.get(name)
	);
}

export function emoteToken(name: string): Token {
	return {
		type: "emote",
		value: name,
		label: name,
	};
}

export function mentionToken(login: string, displayName: string): Token {
	return {
		type: "mention",
		value: login,
		label: `@${displayName}`,
	};
}

export function chatCodec(chat: Chat): TokenCodec {
	return {
		format: (token) => (token.type === "mention" ? `@${token.value}` : token.value),
		parse(text) {
			const value: TokenInputValue = [];

			for (const part of text.split(/(\s+)/)) {
				const token = wordToken(chat, part);
				const last = value.at(-1);

				if (token) {
					value.push(token);
				} else if (typeof last === "string") {
					value[value.length - 1] = last + part;
				} else if (part) {
					value.push(part);
				}
			}

			return value;
		},
	};
}

// Used for lining up offsets with the editor
export function plainText(value: TokenInputValue) {
	return value.map((part) => (typeof part === "string" ? part : "\u{fffc}")).join("");
}

function wordToken(chat: Chat, word: string) {
	if (/^@\w+$/.test(word)) {
		const login = word.slice(1);
		const viewer = chat.channel.viewers.getByLogin(login.toLowerCase());

		return mentionToken(login, viewer?.user.displayName ?? login);
	}

	return findEmote(chat, word) ? emoteToken(word) : undefined;
}
