import type { TextRange, Token, TokenInputController } from "@ui-sdk/core/token-input";

import type { Command } from "#lib/commands/index.ts";
import type { Emote } from "#lib/emotes.ts";
import type { Chat } from "#lib/models/chat.svelte.ts";
import type { User } from "#lib/models/user.svelte.ts";
import type { Viewer } from "#lib/models/viewer.svelte.ts";
import { app } from "#lib/app.svelte.ts";
import { hasPermission, commands } from "#lib/commands/index.ts";
import { emoteSources } from "#lib/emotes.ts";
import { log } from "#lib/log.ts";
import { debounce } from "#lib/util/index.ts";

import { emoteContent, mentionToken, plainText } from "./tokens";

const collator = new Intl.Collator();

interface BaseSuggestion {
	value: string;
	display: string;
}

export interface CommandSuggestion extends BaseSuggestion {
	type: "command";
	command: Command;
}

export interface EmoteSuggestion extends BaseSuggestion {
	type: "emote";
	imageUrl: string;
}

export interface UserSuggestion extends BaseSuggestion {
	type: "user";
	style: string;
	user: User;
	role?: "broadcaster" | "moderator" | "vip";
}

export type Suggestion = CommandSuggestion | EmoteSuggestion | UserSuggestion;

export type Trigger = "@" | ":" | "/";

interface SearchOptions<T> {
	source: () => T[];
	comparee: (item: T) => string;
	map: (item: T) => Suggestion;
}

interface Match<T> {
	item: T;
	name: string;
	rank: number;
}

function toContent(suggestion: Suggestion): string | Token {
	switch (suggestion.type) {
		case "emote":
			return emoteContent(suggestion.value);
		case "user":
			return mentionToken(suggestion.value, suggestion.display);
		default:
			return suggestion.value;
	}
}

function roleOf(viewer: Viewer): UserSuggestion["role"] {
	if (viewer.broadcaster) {
		return "broadcaster";
	}

	if (viewer.moderator) {
		return "moderator";
	}

	if (viewer.vip) {
		return "vip";
	}

	return undefined;
}

function isTrigger(char: string): char is Trigger {
	return char === "@" || char === ":" || char === "/";
}

export class Completer {
	public suggestions: Suggestion[] = [];

	readonly #chat: Chat;
	readonly #input: TokenInputController;

	#query = "";
	#current = 0;

	#options: Record<Trigger, SearchOptions<any>>;

	// Where the inserted suggestion and its trailing space are while cycling.
	#span: TextRange | null = null;

	// Debounced so a burst of keystrokes collapses into a single batched request.
	#hydrateAvatars = debounce((users: User[]) => {
		this.#chat.channel.client.users
			.fetchAvatars(users)
			.catch(log.swallow("Failed to load avatars"));
	}, 200);

	public constructor(chat: Chat, input: TokenInputController) {
		this.#chat = chat;
		this.#input = input;

		const commandOptions: SearchOptions<Command> = {
			source: () => commands.filter((command) => hasPermission(command, chat.channel)),
			comparee: (item) => item.name,
			map: (item) => ({
				type: "command" as const,
				value: `/${item.name}`,
				display: `/${item.name}`,
				command: item,
			}),
		};

		const emoteOptions: SearchOptions<Emote> = {
			source: () => [
				...(app.user?.ownEmotes ?? []),
				...app.emotes.values(),
				...chat.channel.emotes.values(),
			],
			comparee: (item) => item.displayName,
			map: (item) => {
				const sources = emoteSources(item);
				const image = sources.find((source) => source.density === "2x") ?? sources[0];

				return {
					type: "emote" as const,
					value: item.displayName,
					display: item.displayName,
					imageUrl: image.url,
				};
			},
		};

		const viewerOptions: SearchOptions<Viewer> = {
			source: () => chat.channel.viewers.values().toArray(),
			comparee: (item) => item.username,
			map: (item) => ({
				type: "user" as const,
				// Localized names are mentioned by login, as Twitch does.
				value: item.user.localizedName ? item.username : item.user.displayName,
				display: item.user.displayName,
				style: item.user.style,
				user: item.user,
				role: roleOf(item),
			}),
		};

		this.#options = {
			"/": commandOptions,
			":": emoteOptions,
			"@": viewerOptions,
		};
	}

	public tab(shift: boolean) {
		if (this.suggestions.length) {
			if (shift) {
				this.#prev();
			} else {
				this.#next();
			}

			this.#complete();
		} else {
			const { text, caret } = this.#read();

			// Ignore if in the middle of a word.
			if (text.charAt(caret).trim() !== "") {
				return;
			}

			this.#searchWord(text, caret);

			if (this.suggestions.length) {
				this.#complete();
			}
		}
	}

	public suggest(trigger: Trigger, query: string) {
		const suggestions = this.#search(this.#options[trigger], query);

		// Backfill avatars for the visible user suggestions only, keeping the
		// request small instead of hydrating every chatter.
		const users = suggestions
			.filter((suggestion) => suggestion.type === "user")
			.map((suggestion) => suggestion.user);

		if (users.length) {
			this.#hydrateAvatars(users);
		}

		return suggestions;
	}

	public reset() {
		this.#span = null;
		this.#query = "";
		this.suggestions = [];
		this.#current = 0;
	}

	#complete() {
		const suggestion = this.suggestions[this.#current];
		const { text, caret } = this.#read();

		// The word being completed ends at the caret. Once a suggestion was
		// inserted, cycling replaces that instead.
		const start = this.#span?.start ?? caret - this.#query.length;
		let end = this.#span?.end ?? caret;

		while (/\s/.test(text.charAt(end))) {
			end++;
		}

		const content = toContent(suggestion);
		this.#input.insert([content, " "], { at: { start, end } });

		const length = typeof content === "string" ? content.length : 1;
		this.#span = { start, end: start + length + 1 };
	}

	#next() {
		this.#current = (this.#current + 1) % this.suggestions.length;
	}

	#prev() {
		this.#current = (this.#current - 1 + this.suggestions.length) % this.suggestions.length;
	}

	#read() {
		const text = plainText(this.#input.getValue());
		const caret = this.#input.editor.selection()?.start ?? text.length;

		return { text, caret };
	}

	#searchWord(text: string, caret: number) {
		const word =
			text
				.slice(0, caret)
				.split(/[\s\u{fffc}]/u)
				.pop() ?? "";
		const trigger = word.charAt(0);

		this.#span = null;

		if (isTrigger(trigger)) {
			this.#query = word;
			this.suggestions = this.suggest(trigger, word.slice(1));

			return;
		}

		this.#query = word;

		const emotes = this.#search(this.#options[":"], this.#query, true);
		const names = new Set(emotes.map((suggestion) => suggestion.value));

		this.suggestions = [
			...emotes,
			...this.#search(this.#options["@"], this.#query, true).filter(
				(suggestion) => !names.has(suggestion.value),
			),
		];
	}

	#search<T>(options: SearchOptions<T>, text: string, tab = false) {
		const query = text.toLowerCase();

		if (!query) {
			return [];
		}

		const matches: Match<T>[] = [];
		const seen = new Set<string>();

		for (const item of options.source()) {
			const name = options.comparee(item);

			if (seen.has(name)) {
				continue;
			}

			seen.add(name);

			const lower = name.toLowerCase();

			// Exact matches > prefixes > substrings
			if (lower === query) {
				matches.push({ item, name, rank: 0 });
			} else if (lower.startsWith(query)) {
				matches.push({ item, name, rank: 1 });
			} else if (!tab && lower.includes(query)) {
				matches.push({ item, name, rank: 2 });
			}
		}

		return matches
			.toSorted((a, b) => a.rank - b.rank || collator.compare(a.name, b.name))
			.slice(0, 25)
			.map(({ item }) => options.map(item));
	}
}
