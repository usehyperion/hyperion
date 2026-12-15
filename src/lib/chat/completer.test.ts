import type {
	TextRange,
	Token,
	TokenInputController,
	TokenInputValue,
} from "@ui-sdk/core/token-input";
import type { Emote } from "@usehyperion/types";
import { toText } from "@ui-sdk/core/token-input";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Chat } from "#lib/models/chat.svelte.ts";
import type { Viewer } from "#lib/models/viewer.svelte.ts";
import type { settings } from "#lib/settings.ts";

import { Completer } from "./completer.ts";
import { chatCodec } from "./tokens.ts";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.ts"));

vi.mock(import("#lib/settings.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	settings: { state: { "chat.emotes.inputPreviews": true } } as unknown as typeof settings,
}));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: { user: null, emotes: new Map([["Kappa", emote("Kappa")]]) } as unknown as typeof app,
}));

vi.mock(import("#lib/commands/index.ts"), () => ({
	commands: [],
	hasPermission: () => true,
}));

let chat: Chat;
let input: FakeInput;
let completer: Completer;

beforeEach(() => {
	const viewers = new Map([
		["1", viewer("alice", "アリス")],
		["2", viewer("kappaking", "KappaKing")],
	]);

	// Only what the completer reads.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	chat = {
		channel: {
			emotes: new Map([
				["Kappa", emote("Kappa")],
				["KappaPride", emote("KappaPride")],
			]),
			viewers,
			client: { users: { fetchAvatars: async () => {} } },
		},
	} as unknown as Chat;

	input = new FakeInput();
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	completer = new Completer(chat, input as unknown as TokenInputController);
});

// Holds the value as single characters and tokens, so offsets match the
// editor's, where a token counts as one.
class FakeInput {
	public value: TokenInputValue = [];
	public caret = 0;

	public editor = {
		selection: () => ({ start: this.caret, end: this.caret }),
	};

	public getValue() {
		return this.value;
	}

	public insert(content: TokenInputValue, { at }: { at: TextRange }) {
		const inserted = units(content);
		const next = units(this.value);

		next.splice(at.start, at.end - at.start, ...inserted);

		this.value = next;
		this.caret = at.start + inserted.length;
	}
}

function units(value: TokenInputValue) {
	return value.flatMap<string | Token>((part) =>
		typeof part === "string" ? part.split("") : [part],
	);
}

function emote(name: string): Emote {
	return {
		provider: "Twitch",
		id: name,
		name,
		displayName: name,
		width: 28,
		height: 28,
		displayWidth: 28,
		displayHeight: 28,
		srcset: [`https://example.com/${name} 1x`],
	};
}

function viewer(login: string, displayName: string) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return {
		username: login,
		user: { displayName, localizedName: displayName.toLowerCase() !== login, style: "" },
	} as unknown as Viewer;
}

function type(text: string, cursor = text.length) {
	completer.reset();
	input.value = [text];
	input.caret = cursor;
}

function text() {
	return toText(input.getValue(), chatCodec(chat));
}

describe("Completer", () => {
	it("replaces the inserted suggestion when cycling", () => {
		type("hi Kap");

		completer.tab(false);
		expect(text()).toBe("hi Kappa ");

		completer.tab(false);
		expect(text()).toBe("hi KappaPride ");

		completer.tab(true);
		expect(text()).toBe("hi Kappa ");
	});

	it("keeps the text after the cursor when cycling", () => {
		type("Kap world", 3);

		completer.tab(false);
		expect(text()).toBe("Kappa world");

		completer.tab(false);
		expect(text()).toBe("KappaPride world");
	});

	it("suggests each name once", () => {
		type("Kap");

		completer.tab(false);

		expect(completer.suggestions.map((suggestion) => suggestion.value)).toEqual([
			"Kappa",
			"KappaPride",
			"KappaKing",
		]);
	});

	it("mentions users with localized names by login", () => {
		type("hey @ali");

		completer.tab(false);
		expect(text()).toBe("hey @alice ");
		expect(input.value).toContainEqual({ type: "mention", value: "alice", label: "@アリス" });
	});

	it("completes the word after a token", () => {
		input.value = ["hi ", { type: "emote", value: "Kappa", label: "Kappa" }, " Kap"];
		input.caret = 8;

		completer.tab(false);
		expect(text()).toBe("hi Kappa Kappa ");
	});

	it("does nothing in the middle of a word", () => {
		type("Kappa", 2);

		completer.tab(false);
		expect(text()).toBe("Kappa");
	});
});
