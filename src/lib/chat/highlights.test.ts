import { describe, expect, it, vi } from "vite-plus/test";

import { KEYWORD_HIGHLIGHT, matchesKeyword, type KeywordHighlightConfig } from "./highlights.js";

vi.mock(import("@tauri-apps/plugin-os"));

function keyword(pattern: string, options: Partial<KeywordHighlightConfig> = {}) {
	return { ...KEYWORD_HIGHLIGHT.defaults, pattern, ...options };
}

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
