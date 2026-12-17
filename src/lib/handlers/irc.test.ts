import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { IrcMessage } from "#lib/twitch/irc.ts";

import type { Handler } from "./helper.ts";
import { dispatch } from "./index.ts";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("#lib/log.ts"));

vi.mock(import("#lib/shell/popout.ts"), () => import("#test/mocks/popout.ts"));

vi.mock(import("#lib/settings.ts"), () => import("#test/mocks/settings.ts"));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: {
		user: {
			id: "me",
			username: "me",
		},
		channels: {
			get: (id: string) => (id === channel.id ? channel : undefined),
			getByLogin: (login: string) => (login === "hyperion" ? channel : undefined),
		},
	} as unknown as typeof app,
}));

// Generated from raw IRC lines by the backend's tests in src-tauri/src/irc/message/fixtures.rs.
const fixtures = import.meta.glob<IrcMessage>("#test/fixtures/irc/*.json", {
	eager: true,
	import: "parsed",
});

const handlers = import.meta.glob<Handler>("./irc/*.ts", {
	eager: true,
	import: "default",
});

const message = {
	id: "00000000-0000-4000-8000-000000000001",
	deleted: false,
	isUser: () => true,
};

const chat = {
	get: (id: string) => (id === message.id ? message : undefined),
	mode: {},
	deleteMessages: vi.fn(),
	event: vi.fn(),
	notice: vi.fn(),
};

const channel = {
	id: "11111111",
	receivesModActions: false,
	isLeadMod: false,
	chat,
	viewers: { fetch: vi.fn(async (id: string) => ({ id })) },
};

beforeEach(() => {
	vi.clearAllMocks();

	message.deleted = false;
	chat.mode = {};
	channel.isLeadMod = false;
});

function fixture(name: string) {
	const parsed = fixtures[`/test/fixtures/irc/${name}.json`];

	if (!parsed) {
		throw new Error(`No fixture named ${name}`);
	}

	return parsed;
}

async function receive(name: string) {
	const parsed = fixture(name);
	await dispatch("irc", parsed);
}

describe("IRC handlers", () => {
	it("have a handler for every message the backend sends", () => {
		const names = new Set(Object.values(handlers).map((handler) => handler.name));

		for (const parsed of Object.values(fixtures)) {
			expect(names).toContain(parsed.type);
		}
	});

	it("deletes a timed out user's messages and shows the duration", async () => {
		await receive("clearchat-timeout");

		expect(chat.deleteMessages).toHaveBeenCalledWith("22222222");
		expect(chat.event).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ seconds: 600, viewer: { id: "22222222" } }),
			expect.anything(),
		);
	});

	it("deletes a banned user's messages", async () => {
		await receive("clearchat-ban");

		expect(chat.deleteMessages).toHaveBeenCalledWith("22222222");
		expect(chat.event).toHaveBeenCalledWith(
			expect.anything(),
			expect.objectContaining({ banned: true }),
			expect.anything(),
		);
	});

	it("deletes every message when chat is cleared", async () => {
		await receive("clearchat-clear");

		expect(chat.deleteMessages).toHaveBeenCalledWith();
	});

	it("marks a single deleted message", async () => {
		await receive("clearmsg");

		expect(message.deleted).toBe(true);
	});

	it("applies room modes, reading -1 as follower-only being off", async () => {
		await receive("roomstate");

		expect(chat.mode).toEqual({
			subOnly: false,
			followerOnly: null,
			slow: 30,
			unique: false,
			emoteOnly: false,
		});
	});

	it("recognizes the user as a lead moderator from their badges", async () => {
		await receive("userstate");

		expect(channel.isLeadMod).toBe(true);
	});
});
