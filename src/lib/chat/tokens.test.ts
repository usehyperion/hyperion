import { fromText, toText } from "@ui-sdk/core/token-input";
import { describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Chat } from "#lib/models/chat.svelte.ts";
import { settings } from "#lib/settings.ts";

import { chatCodec, typedToken } from "./tokens.ts";

vi.mock(import("@tauri-apps/plugin-os"));

vi.mock(import("#lib/settings.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	settings: { state: { "chat.emotes.inputPreviews": true } } as unknown as typeof settings,
}));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: { user: null, emotes: new Map([["Kappa", {}]]) } as unknown as typeof app,
}));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const chat = {
	channel: {
		emotes: new Map([["KappaPride", {}]]),
		viewers: {
			getByLogin: (login: string) =>
				login === "alice" ? { user: { displayName: "アリス" } } : undefined,
		},
	},
} as unknown as Chat;

const codec = chatCodec(chat);

describe("chatCodec", () => {
	it("reads emotes and mentions out of text", () => {
		expect(fromText("hi @alice Kappa  KappaPride!", codec)).toEqual([
			"hi ",
			{ type: "mention", value: "alice", label: "@アリス" },
			" ",
			{ type: "emote", value: "Kappa", label: "Kappa" },
			"  KappaPride!",
		]);
	});

	it("keeps emotes as text while previews are off", () => {
		settings.state["chat.emotes.inputPreviews"] = false;

		expect(fromText("Kappa @alice", codec)).toEqual([
			"Kappa ",
			{ type: "mention", value: "alice", label: "@アリス" },
		]);

		settings.state["chat.emotes.inputPreviews"] = true;
	});

	it("labels unknown mentions by what was typed", () => {
		expect(fromText("@Bob", codec)).toEqual([{ type: "mention", value: "Bob", label: "@Bob" }]);
	});

	it("writes back the text it read", () => {
		const text = "@alice Kappa hi @Bob KappaPride";

		expect(toText(fromText(text, codec), codec)).toBe(text);
	});
});

describe("typedToken", () => {
	it("converts the word before a typed space", () => {
		expect(typedToken(chat, "hi Kappa ", 9)).toEqual({
			token: { type: "emote", value: "Kappa", label: "Kappa" },
			range: { start: 3, end: 9 },
		});
	});

	it("starts the word after a token", () => {
		expect(typedToken(chat, "\u{fffc}@alice ", 8)?.range).toEqual({ start: 1, end: 8 });
	});

	it("ignores words that aren't followed by whitespace or aren't emotes", () => {
		expect(typedToken(chat, "Kappa", 5)).toBeUndefined();
		expect(typedToken(chat, "hi there ", 9)).toBeUndefined();
	});
});
