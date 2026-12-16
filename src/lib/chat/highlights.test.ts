import { describe, expect, it, vi } from "vite-plus/test";

import type { Viewer } from "#lib/models/viewer.svelte.ts";

import type { KeywordHighlightConfig } from "./highlights.ts";
import { defaultHighlights, highlightOf, KEYWORD_HIGHLIGHT, matchesKeyword } from "./highlights.ts";

vi.mock(import("@tauri-apps/plugin-os"));

function keyword(pattern: string, options: Partial<KeywordHighlightConfig> = {}) {
	return { ...KEYWORD_HIGHLIGHT.defaults, pattern, ...options };
}

function viewer(roles: Partial<Viewer>) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return roles as unknown as Viewer;
}

describe("highlightOf", () => {
	it("skips a disabled highlight for an enabled one the viewer also has", () => {
		const configs = defaultHighlights();
		configs.vip.enabled = false;
		configs.subscriber.enabled = true;

		expect(highlightOf("hi", viewer({ vip: true, subscriber: true }), "me", configs)).toBe(
			"subscriber",
		);
	});

	it("prefers a mention over the sender's roles", () => {
		const configs = defaultHighlights();
		configs.moderator.enabled = true;

		expect(highlightOf("hi @me", viewer({ moderator: true }), "me", configs)).toBe("mention");
	});

	it("has no highlight when every one the viewer has is disabled", () => {
		expect(
			highlightOf("hi", viewer({ moderator: true }), "me", defaultHighlights()),
		).toBeNull();
	});
});

describe("matchesKeyword", () => {
	it("matches plain patterns literally", () => {
		expect(matchesKeyword("what is c++", keyword("c++"))).toBe(true);
		expect(matchesKeyword("what is c", keyword("c++"))).toBe(false);
	});

	it("matches whole words that start or end with symbols", () => {
		const config = keyword("c++", { wholeWord: true });

		expect(matchesKeyword("c++ is fun", config)).toBe(true);
		expect(matchesKeyword("hi @mods", keyword("@mods", { wholeWord: true }))).toBe(true);
	});

	it("applies whole word matching to every regex alternative", () => {
		const config = keyword("foo|bar", { regex: true, wholeWord: true });

		expect(matchesKeyword("bar", config)).toBe(true);
		expect(matchesKeyword("barn", config)).toBe(false);
		expect(matchesKeyword("food", config)).toBe(false);
	});

	it("doesn't match anything with an invalid regex", () => {
		expect(matchesKeyword("(", keyword("(", { regex: true }))).toBe(false);
	});
});
