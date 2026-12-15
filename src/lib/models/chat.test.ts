import { describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { settings } from "#lib/settings.ts";

import type { Channel } from "./channel.svelte.ts";
import type { Message } from "./message/message.svelte.ts";
import { Chat, MAX_MESSAGES, MAX_PAUSED_MESSAGES } from "./chat.svelte.ts";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("#lib/log.ts"));

vi.mock(import("#lib/shell/popout.ts"), () => ({
	openPopout: vi.fn(),
}));

vi.mock(import("#lib/settings.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	settings: { state: {} } as unknown as typeof settings,
}));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: {} as unknown as typeof app,
}));

let nextId = 0;

function message(recent = false) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return { id: String(nextId++), recent } as unknown as Message;
}

function fill(chat: Chat, count: number) {
	const added = Array.from({ length: count }, () => message());

	for (const m of added) {
		chat.add(m);
	}

	return added;
}

function createChat() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return new Chat({} as unknown as Channel);
}

describe("Chat", () => {
	it("drops the oldest messages once over the limit", () => {
		const chat = createChat();
		const [oldest] = fill(chat, MAX_MESSAGES + 1);
		const newest = message();

		chat.add(newest);

		expect(chat.messages.length).toBeLessThanOrEqual(MAX_MESSAGES);
		expect(chat.messages).not.toContain(oldest);
		expect(chat.get(oldest.id)).toBeUndefined();
		expect(chat.get(newest.id)).toBe(newest);
	});

	it("keeps every message while paused and trims once resumed", () => {
		const chat = createChat();
		chat.paused = true;

		const [oldest] = fill(chat, MAX_MESSAGES + 10);

		expect(chat.messages).toHaveLength(MAX_MESSAGES + 10);

		chat.paused = false;

		expect(chat.messages.length).toBeLessThanOrEqual(MAX_MESSAGES);
		expect(chat.get(oldest.id)).toBeUndefined();
	});

	it("drops the oldest messages while paused once over the paused limit", () => {
		const chat = createChat();
		chat.paused = true;

		const [oldest] = fill(chat, MAX_PAUSED_MESSAGES + 1);

		expect(chat.messages.length).toBeLessThanOrEqual(MAX_PAUSED_MESSAGES);
		expect(chat.messages.length).toBeGreaterThan(MAX_MESSAGES);
		expect(chat.get(oldest.id)).toBeUndefined();
	});

	it("inserts recent messages after earlier ones when trimmed in between", () => {
		const chat = createChat();
		const earlier = message(true);

		chat.add(earlier);
		fill(chat, MAX_MESSAGES + 1);

		const recent = message(true);
		chat.add(recent);

		const live = chat.messages.filter((m) => !m.recent);

		expect(chat.messages[0]).toBe(recent);
		expect(chat.messages.slice(1)).toEqual(live);
	});
});
