// @vitest-environment happy-dom
import { flushSync } from "svelte";
import { test, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Channel } from "#lib/models/channel.svelte.ts";
import type { PrivmsgMessage } from "#lib/twitch/irc.ts";
import { Chat, MAX_MESSAGES } from "#lib/models/chat.svelte.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";
import { fakeLayout } from "#test/helpers/layout.ts";
import { render } from "#test/helpers/render.ts";

import ChatView from "./Chat.svelte";

vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("@tauri-apps/api/core"));
// @ts-expect-error
vi.mock(import("@tauri-store/svelte"), () => import("#test/mocks/tauri-store.svelte.ts"));

vi.mock(import("#lib/log.ts"));
vi.mock(import("#lib/shell/popout.ts"), () => import("#test/mocks/popout.ts"));

vi.mock(import("#lib/app.svelte.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	app: {
		emotes: new Map(),
		badges: Object.assign(new Map(), { users: new Map() }),
	} as unknown as typeof app,
}));

const fixtures = Object.values(
	import.meta.glob<PrivmsgMessage>("#test/fixtures/irc/privmsg-*.json", {
		eager: true,
		import: "parsed",
	}),
).filter((data) => !data.source);

let nextId = 0;

const viewer = { id: "22222222", user: { id: "22222222" } };

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const channel = {
	id: "11111111",
	user: { id: "11111111", username: "channel" },
	banned: false,
	isMod: false,
	badges: new Map(),
	emotes: new Map(),
	cheermotes: new Map(),
	viewers: { get: () => viewer, getByLogin: () => undefined, set() {} },
} as unknown as Channel;

/**
 * Creates user messages from the IRC fixtures, as they would arrive in chat.
 */
function messages(count: number) {
	return Promise.all(
		Array.from({ length: count }, (_, i) => {
			const data = structuredClone(fixtures[i % fixtures.length]);
			data.message_id = String(nextId++);

			return UserMessage.fromIrc(channel, data);
		}),
	);
}

async function fill(chat: Chat, count: number) {
	for (const message of await messages(count)) {
		chat.add(message);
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

/**
 * Lets the event loop turn. Benchmark iterations only await microtasks, and the DOM nodes they
 * discard can't be collected until a macrotask runs, so memory would otherwise grow until the
 * benchmark ends.
 */
function nextTask() {
	return new Promise<void>((resolve) => setImmediate(resolve));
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

test("render at the message limit", async ({ bench }) => {
	const before = heapUsed();

	const chat = new Chat(channel);
	Object.assign(channel, { chat });

	const view = render(ChatView, { chat });

	await fill(chat, MAX_MESSAGES);
	await frame();
	await wait(200);

	await bench.compare(
		bench("add", { afterEach: nextTask }, async () => {
			await fill(chat, 1);
			await frame();
		}),
		bench(
			"add and trim",
			{
				async beforeEach() {
					await fill(chat, MAX_MESSAGES - chat.messages.length);
					await frame();
				},
				afterEach: nextTask,
			},
			async () => {
				await fill(chat, 1);
				await frame();
			},
		),
	);

	if (chat.paused || chat.messages.length > MAX_MESSAGES) {
		throw new Error("The chat stopped trimming; the benchmark is invalid.");
	}

	const after = heapUsed();

	console.log(
		`heap at ${MAX_MESSAGES} messages: ${mb(after)}, ${mb(after - before)} for this chat`,
	);

	// Otherwise the chat stays mounted and counts toward the next test's heap.
	await view.unmount();
});

test.skipIf(!globalThis.gc)("heap per message", async () => {
	const count = 5000;

	gc!();
	const before = process.memoryUsage().heapUsed;

	const chat = new Chat(channel);
	chat.paused = true;

	const created = await messages(count);

	let nodes = 0;

	for (const message of created) {
		// Parsed once rendered, which every message is while at the bottom.
		nodes += message.nodes.length;
		chat.add(message);
	}

	// Reading every index through the proxy gives each one a signal, as `findIndex` does.
	const chars = chat.messages.reduce((sum, message) => sum + message.text.length, 0);

	created.length = 0;
	gc!();

	const after = process.memoryUsage().heapUsed;

	console.log(
		`heap per message: ${Math.round((after - before) / count)} bytes`,
		`(${chars / count} chars, ${nodes / count} nodes on average)`,
	);
});
