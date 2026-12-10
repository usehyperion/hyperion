import type { Emote } from "@usehyperion/types";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { app } from "../app.svelte.js";
import type { Chat } from "../models/chat.svelte.js";
import type { Viewer } from "../models/viewer.svelte.js";

import { Completer } from "./completer.svelte.js";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.js"));

vi.mock(import("#lib/app.svelte.js"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: { user: null, emotes: new Map([["Kappa", emote("Kappa")]]) } as unknown as typeof app,
}));

vi.mock(import("#lib/commands/index.js"), () => ({
	commands: [],
	hasPermission: () => true,
}));

let chat: Chat;
let input: HTMLInputElement;

beforeEach(() => {
	const viewers = new Map([
		["1", viewer("alice", "アリス")],
		["2", viewer("kappaking", "KappaKing")],
	]);

	// Only what the completer reads.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	chat = {
		value: "",
		channel: {
			emotes: new Map([
				["Kappa", emote("Kappa")],
				["KappaPride", emote("KappaPride")],
			]),
			viewers,
			client: { users: { fetchAvatars: async () => {} } },
		},
	} as unknown as Chat;

	const fake = {
		selectionStart: 0,
		focus() {},
		setSelectionRange(start: number) {
			fake.selectionStart = start;
		},
	};

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	input = fake as unknown as HTMLInputElement;
});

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

function type(completer: Completer, text: string, cursor = text.length) {
	completer.reset();
	chat.value = text;
	input.selectionStart = cursor;
}

describe("Completer", () => {
	it("replaces the inserted suggestion when cycling", () => {
		const completer = new Completer(chat, input);
		type(completer, "hi Kap");

		completer.tab(false);
		expect(chat.value).toBe("hi Kappa ");

		completer.tab(false);
		expect(chat.value).toBe("hi KappaPride ");

		completer.tab(true);
		expect(chat.value).toBe("hi Kappa ");
	});

	it("keeps the text after the cursor when cycling", () => {
		const completer = new Completer(chat, input);
		type(completer, "Kap world", 3);

		completer.tab(false);
		expect(chat.value).toBe("Kappa world");

		completer.tab(false);
		expect(chat.value).toBe("KappaPride world");
	});

	it("suggests each name once", () => {
		const completer = new Completer(chat, input);
		type(completer, "Kap");

		completer.tab(false);

		expect(completer.suggestions.map((suggestion) => suggestion.value)).toEqual([
			"Kappa",
			"KappaPride",
			"KappaKing",
		]);
	});

	it("mentions users with localized names by login", () => {
		const completer = new Completer(chat, input);
		type(completer, "hey @ali");

		completer.tab(false);
		expect(chat.value).toBe("hey @alice ");
	});

	it("does nothing in the middle of a word", () => {
		const completer = new Completer(chat, input);
		type(completer, "Kappa", 2);

		completer.tab(false);
		expect(chat.value).toBe("Kappa");
	});
});
