import { fromText, toText } from "@ui-sdk/core/token-input";
import { describe, expect, it, vi } from "vite-plus/test";

import type { app } from "../app.svelte.js";
import type { Chat } from "../models/chat.svelte.js";

import { chatCodec } from "./tokens.js";

vi.mock(import("@tauri-apps/plugin-os"));

vi.mock(import("#lib/app.svelte.js"), () => ({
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

	it("labels unknown mentions by what was typed", () => {
		expect(fromText("@Bob", codec)).toEqual([{ type: "mention", value: "Bob", label: "@Bob" }]);
	});

	it("writes back the text it read", () => {
		const text = "@alice Kappa hi @Bob KappaPride";

		expect(toText(fromText(text, codec), codec)).toBe(text);
	});
});
