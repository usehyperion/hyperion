// @vitest-environment happy-dom
import { flushSync, mount, unmount } from "svelte";
import { test, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Channel } from "#lib/models/channel.svelte.ts";
import type { Message } from "#lib/models/message/message.svelte.ts";
import type { settings } from "#lib/settings.ts";
import type { PrivmsgMessage } from "#lib/twitch/irc.ts";
import { Chat } from "#lib/models/chat.svelte.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";
import { fakeLayout } from "#lib/test/layout.ts";

import ChatView from "./Chat.svelte";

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
	app: {
		emotes: new Map(),
		badges: Object.assign(new Map(), { users: new Map() }),
	} as unknown as typeof app,
}));

const fixtures = Object.values(
	import.meta.glob<PrivmsgMessage>("../../../../fixtures/irc/privmsg-*.json", {
		eager: true,
		import: "parsed",
	}),
).filter((data) => !data.source);

let nextId = 0;

class TestMessage {
	public readonly id = String(nextId++);
	public readonly recent = false;
	public readonly timestamp = new Date(0);

	public isEvent() {
		return false;
	}

	public isUser() {
		return false;
	}
}

function fill(chat: Chat, count: number) {
	for (let i = 0; i < count; i++) {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		chat.add(new TestMessage() as unknown as Message);
	}
}

/**
 * Runs what a browser would before the next paint: effects and resize observers.
 */
async function frame() {
	flushSync();
	await Promise.resolve();
	flushSync();
}

function heapUsed() {
	globalThis.gc?.();
	return process.memoryUsage().heapUsed;
}

function mb(bytes: number) {
	return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function wait(ms: number) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

fakeLayout();

test.for([1000, 2000, 5000, 10_000])("render at %i messages", async (cap, { bench }) => {
	const before = heapUsed();

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const chat = new Chat({} as unknown as Channel);
	chat.maxMessages = cap;

	const target = document.createElement("div");
	document.body.append(target);

	const component = mount(ChatView, { target, props: { chat } });

	fill(chat, cap);
	await frame();
	await wait(200);

	await bench.compare(
		bench("add", async () => {
			fill(chat, 1);
			await frame();
		}),
		bench(
			"add and trim",
			{
				async beforeEach() {
					fill(chat, cap - chat.messages.length);
					await frame();
				},
			},
			async () => {
				fill(chat, 1);
				await frame();
			},
		),
	);

	if (chat.paused || chat.messages.length > cap) {
		throw new Error("The chat stopped trimming; the benchmark is invalid.");
	}

	const after = heapUsed();

	console.log(`heap at ${cap} messages: ${mb(after)}, ${mb(after - before)} for this chat`);

	// Otherwise the chat stays mounted and counts toward the next case's heap.
	await unmount(component);
	target.remove();
});

test.skipIf(!globalThis.gc)("heap per message", async () => {
	const count = 5000;
	const viewer = { user: { id: "22222222" } };

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const channel = {
		id: "11111111",
		badges: new Map(),
		emotes: new Map(),
		cheermotes: new Map(),
		viewers: { get: () => viewer, getByLogin: () => undefined },
	} as unknown as Channel;

	gc!();
	const before = process.memoryUsage().heapUsed;

	const chat = new Chat(channel);
	chat.paused = true;

	const messages = await Promise.all(
		Array.from({ length: count }, (_, i) => {
			const data = structuredClone(fixtures[i % fixtures.length]);
			data.message_id = String(nextId++);

			return UserMessage.fromIrc(channel, data);
		}),
	);

	let nodes = 0;

	for (const message of messages) {
		// Parsed once rendered, which every message is while at the bottom.
		nodes += message.nodes.length;
		chat.add(message);
	}

	// Reading every index through the proxy gives each one a signal, as `findIndex` does.
	const chars = chat.messages.reduce((sum, message) => sum + message.text.length, 0);

	messages.length = 0;
	gc!();

	const after = process.memoryUsage().heapUsed;

	console.log(
		`heap per message: ${Math.round((after - before) / count)} bytes`,
		`(${chars / count} chars, ${nodes / count} nodes on average)`,
	);
});
