import type { Emote } from "@usehyperion/types";
import { describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Cheermote } from "#lib/graphql/twitch.ts";
import type { Emote as IrcEmote } from "#lib/twitch/irc.ts";
import type { AutoModFragment } from "#lib/twitch/pubsub.ts";

import type { UserMessage } from "./user-message.svelte.ts";
import { parse } from "./parse";

vi.mock(import("#lib/settings.ts"), () => import("#test/mocks/settings.ts"));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: { emotes: new Map() } as unknown as typeof app,
}));

interface Fixture {
	emotes?: IrcEmote[];
	fragments?: AutoModFragment[];
}

const snowy = emote("SoSnowy", true);
const pepe = emote("PepeHands");

const channelEmotes = new Map([
	[snowy.name, snowy],
	[pepe.name, pepe],
]);

const cheermotes = new Map<string, Cheermote>([
	[
		"cheer",
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		{
			prefix: "Cheer",
			tiers: [
				{ bits: 1, color: "#979797", images: [] },
				{ bits: 100, color: "#9c3ee8", images: [] },
			],
		} as unknown as Cheermote,
	],
]);

function emote(name: string, zeroWidth = false): Emote {
	return {
		provider: "7TV",
		id: name,
		name,
		displayName: name,
		width: 32,
		height: 32,
		displayWidth: 32,
		displayHeight: 32,
		srcset: [],
		zeroWidth,
	};
}

function message(text: string, { emotes = [], fragments }: Fixture = {}) {
	// Only fields the parser needs.
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return {
		text,
		emotes,
		autoMod: fragments ? { fragments } : null,
		author: { id: "1" },
		channel: {
			emotes: channelEmotes,
			cheermotes,
			viewers: { getByLogin: () => undefined },
		},
	} as unknown as UserMessage;
}

function rebuild(text: string, fixture?: Fixture) {
	return parse(message(text, fixture))
		.map((node) => node.value)
		.join("");
}

describe("parse", () => {
	it("keeps every character of the message", () => {
		const text = "Cheer0 hi Cheer100 SoSnowy  PepeHands example.com. @someone 😀 text";

		expect(rebuild(text)).toBe(text);
	});

	it("matches repeated Twitch emotes by position", () => {
		const nodes = parse(
			message("Kappa Kappa", {
				emotes: [
					{ id: "25", code: "Kappa", range: { start: 0, end: 5 } },
					{ id: "25", code: "Kappa", range: { start: 6, end: 11 } },
				],
			}),
		);

		expect(nodes.map((node) => [node.type, node.start, node.end])).toEqual([
			["emote", 0, 5],
			["text", 5, 6],
			["emote", 6, 11],
		]);
	});

	it("layers zero-width emotes onto the preceding emote across whitespace", () => {
		const nodes = parse(message("PepeHands  SoSnowy"));

		expect(nodes.map((node) => node.type)).toEqual(["emote", "text"]);
		expect(nodes[0]).toMatchObject({
			type: "emote",
			data: { emote: pepe, layers: [snowy] },
		});
	});

	it("keeps zero-width emotes that don't follow an emote", () => {
		const nodes = parse(message("hi SoSnowy"));

		expect(nodes.map((node) => node.type)).toEqual(["text", "emote"]);
		expect(nodes[1]).toMatchObject({ data: { emote: snowy, layers: [] } });
	});

	it("only picks the cheer tier the amount reaches", () => {
		const [low, high] = parse(message("Cheer99 Cheer100")).filter(
			(node) => node.type === "cheer",
		);

		expect(low.data.tier.bits).toBe(1);
		expect(high.data.tier.bits).toBe(100);
	});

	it("links domains without the trailing period", () => {
		const [node] = parse(message("example.com."));

		expect(node.type).toBe("link");
		expect(node.type === "link" && node.data.url.hostname).toBe("example.com");
	});

	it("doesn't link text that only contains periods", () => {
		const types = parse(message("wait... v1.2 e.g.")).map((node) => node.type);

		expect(types).not.toContain("link");
	});

	it("recognizes mentions of the longest usernames", () => {
		const [node] = parse(message(`@${"a".repeat(25)}`));

		expect(node.type).toBe("mention");
	});

	it("offsets and marks the fragments AutoMod caught", () => {
		const nodes = parse(
			message("you are bad", {
				fragments: [
					{ text: "you are " },
					// oxlint-disable-next-line typescript/no-unsafe-type-assertion
					{ text: "bad", automod: {} } as AutoModFragment,
				],
			}),
		);

		expect(nodes.map((node) => [node.value, node.start, node.marked])).toEqual([
			["you are ", 0, false],
			["bad", 8, true],
		]);
	});
});
