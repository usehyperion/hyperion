import type { Component } from "svelte";

import type { Viewer } from "#lib/models/viewer.svelte.ts";
import {
	IconBroadcaster,
	IconFirstTimeChat,
	IconKeywordHighlight,
	IconMention,
	IconModerator,
	IconReturningChatter,
	IconSubscriber,
	IconSuspiciousUser,
	IconVip,
} from "#lib/icons.ts";
import { mentions } from "#lib/util/index.ts";

export interface HighlightConfig {
	enabled: boolean;
	color: string;
	style: "default" | "compact" | "background";
}

export interface KeywordHighlightConfig extends HighlightConfig {
	pattern: string;
	regex: boolean;
	wholeWord: boolean;
	matchCase: boolean;
}

interface ViewerHighlight {
	type: HighlightType;
	config: HighlightConfig;
}

interface CustomHighlight {
	type: "custom";
	config: KeywordHighlightConfig;
}

export type MessageHighlight = ViewerHighlight | CustomHighlight;

interface HighlightKind {
	label: string;
	icon: Component;
	defaults: HighlightConfig;
	matches: (viewer: Viewer, text: string, username: string | undefined) => boolean;
}

// Ordered by priority
export const HIGHLIGHTS = {
	mention: {
		label: "Mention",
		icon: IconMention,
		defaults: { enabled: true, color: "#adadb8", style: "background" },
		matches: (_viewer, text, username) => mentions(text, username),
	},
	new: {
		label: "First Time Chat",
		icon: IconFirstTimeChat,
		defaults: { enabled: true, color: "#ff75e6", style: "default" },
		matches: (viewer) => viewer.new,
	},
	returning: {
		label: "Returning Chatter",
		icon: IconReturningChatter,
		defaults: { enabled: true, color: "#00a3a3", style: "default" },
		matches: (viewer) => viewer.returning,
	},
	broadcaster: {
		label: "Broadcaster",
		icon: IconBroadcaster,
		defaults: { enabled: false, color: "#fc3430", style: "default" },
		matches: (viewer) => viewer.broadcaster,
	},
	moderator: {
		label: "Moderator",
		icon: IconModerator,
		defaults: { enabled: false, color: "#00a865", style: "default" },
		matches: (viewer) => viewer.moderator,
	},
	suspicious: {
		label: "Suspicious User",
		icon: IconSuspiciousUser,
		defaults: { enabled: true, color: "#ff8280", style: "default" },
		matches: (viewer) => viewer.suspicious,
	},
	vip: {
		label: "VIP",
		icon: IconVip,
		defaults: { enabled: false, color: "#db00b3", style: "default" },
		matches: (viewer) => viewer.vip,
	},
	subscriber: {
		label: "Subscriber",
		icon: IconSubscriber,
		defaults: { enabled: false, color: "#528bff", style: "default" },
		matches: (viewer) => viewer.subscriber,
	},
} as const satisfies Record<string, HighlightKind>;

export type HighlightType = keyof typeof HIGHLIGHTS;

export const KEYWORD_HIGHLIGHT = {
	label: "Custom",
	icon: IconKeywordHighlight,
	defaults: {
		enabled: true,
		color: "#ff0000",
		style: "default",
		pattern: "",
		regex: false,
		wholeWord: false,
		matchCase: false,
	},
} as const satisfies Omit<HighlightKind, "defaults" | "matches"> & {
	defaults: KeywordHighlightConfig;
};

export function defaultHighlights() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return Object.fromEntries(
		Object.entries(HIGHLIGHTS).map(([type, kind]) => [type, { ...kind.defaults }]),
	) as Record<HighlightType, HighlightConfig>;
}

export function highlightOf(
	text: string,
	viewer: Viewer,
	username: string | undefined,
	configs: Record<HighlightType, HighlightConfig>,
) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const types = Object.keys(HIGHLIGHTS) as HighlightType[];

	return (
		types.find(
			(type) => configs[type].enabled && HIGHLIGHTS[type].matches(viewer, text, username),
		) ?? null
	);
}

export function compilePattern(config: KeywordHighlightConfig) {
	if (!config.pattern.trim()) {
		return null;
	}

	let pattern = config.regex ? config.pattern : RegExp.escape(config.pattern);

	if (config.wholeWord) {
		// \b never matches next to a symbol at either end of the pattern,
		// e.g. "c++".
		pattern = `(?<!\\w)(?:${pattern})(?!\\w)`;
	}

	try {
		return new RegExp(pattern, config.matchCase ? "" : "i");
	} catch {
		return null;
	}
}

const patterns = new Map<string, RegExp | null>();

export function matchesKeyword(text: string, config: KeywordHighlightConfig) {
	const key = JSON.stringify([config.pattern, config.regex, config.wholeWord, config.matchCase]);

	return patterns.getOrInsertComputed(key, () => compilePattern(config))?.test(text) ?? false;
}
