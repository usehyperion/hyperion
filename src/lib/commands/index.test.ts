import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.js";
import type { Channel } from "#lib/models/channel.svelte.js";
import type { settings } from "#lib/settings.js";

import { MutationError } from "#lib/errors/mutation-error.js";

import { execute } from "./index";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.js"));

vi.mock(import("#lib/app.svelte.js"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: { user: { id: "mod" } } as unknown as typeof app,
}));

// The real store syncs with the backend as soon as it's imported.
vi.mock(import("#lib/settings.js"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	settings: { state: {} } as unknown as typeof settings,
}));

const viewer = {
	displayName: "Spammer",
	timeout: vi.fn(),
	warn: vi.fn(),
};

const chat = {
	announce: vi.fn(),
	updateSettings: vi.fn(),
};

const fetchByLogin = vi.fn(async (_login: string) => viewer);

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const channel = {
	id: "channel",
	isMod: true,
	user: { username: "channel" },
	chat,
	viewers: { fetchByLogin },
} as unknown as Channel;

beforeEach(() => {
	vi.clearAllMocks();
});

describe("execute", () => {
	it("passes an unparsable optional argument on to the next one", async () => {
		await execute(channel, "timeout spammer stop spamming");

		expect(viewer.timeout).toHaveBeenCalledWith({ duration: 600, reason: "stop spamming" });
	});

	it("reads durations with units in the argument's unit", async () => {
		await execute(channel, "timeout spammer 1h");
		await execute(channel, "follower-only 1d");

		expect(viewer.timeout).toHaveBeenCalledWith({ duration: 3600, reason: undefined });
		expect(chat.updateSettings).toHaveBeenCalledWith({
			followerOnly: true,
			followerOnlyDuration: 1440,
		});
	});

	it("turns off settings that accept off", async () => {
		await execute(channel, "slow off");
		await execute(channel, "follower-only off");

		expect(chat.updateSettings).toHaveBeenCalledWith({ slow: 0 });
		expect(chat.updateSettings).toHaveBeenCalledWith({
			followerOnly: false,
			followerOnlyDuration: 0,
		});
	});

	it("rejects durations out of range before looking up the user", async () => {
		await expect(execute(channel, "timeout spammer 3w")).rejects.toThrow(
			"Duration must be between 1 and 1,209,600 seconds (14 days).",
		);

		expect(fetchByLogin).not.toHaveBeenCalled();
	});

	it("requires arguments that aren't optional", async () => {
		await expect(execute(channel, "warn spammer")).rejects.toThrow("Missing reason argument.");
		expect(viewer.warn).not.toHaveBeenCalled();
	});

	it("resolves users by their lowercased login", async () => {
		await execute(channel, "TIMEOUT @Spammer");

		expect(fetchByLogin).toHaveBeenCalledWith("spammer");
	});

	it("keeps the spacing inside text arguments", async () => {
		await execute(channel, "announce  hello   world ");

		expect(chat.announce).toHaveBeenCalledWith("hello   world");
	});

	it("explains known failures from Twitch", async () => {
		viewer.timeout.mockRejectedValueOnce(
			new MutationError("TARGET_ALREADY_BANNED", "banUserFromChatRoom"),
		);

		await expect(execute(channel, "timeout spammer")).rejects.toThrow(
			"Spammer is already banned.",
		);
	});
});
