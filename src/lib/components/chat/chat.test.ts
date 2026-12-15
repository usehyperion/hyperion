// @vitest-environment happy-dom
import { flushSync, mount, unmount } from "svelte";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";

import type { app } from "#lib/app.svelte.ts";
import type { Channel } from "#lib/models/channel.svelte.ts";
import type { Message } from "#lib/models/message/message.svelte.ts";
import type { settings } from "#lib/settings.ts";
import { Chat, MAX_MESSAGES } from "#lib/models/chat.svelte.ts";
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
	app: {} as unknown as typeof app,
}));

let nextId = 0;

// A class like real messages so that `$state` doesn't proxy it.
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

function message() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return new TestMessage() as unknown as Message;
}

function fill(chat: Chat, count: number) {
	const added = Array.from({ length: count }, () => message());

	for (const m of added) {
		chat.add(m);
	}

	return added;
}

// Lets virtua measure rows and finish scrolling.
async function settle() {
	for (let i = 0; i < 5; i++) {
		flushSync();
		// oxlint-disable-next-line no-await-in-loop - each round reacts to the previous one
		await new Promise((resolve) => setTimeout(resolve, 0));
	}

	flushSync();
}

async function render() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const chat = new Chat({} as unknown as Channel);
	const target = document.createElement("div");

	document.body.append(target);

	const component = mount(ChatView, { target, props: { chat } });
	const viewport = target.querySelector<HTMLElement>(".chat")!;

	await settle();

	return { chat, component, viewport };
}

async function scroll(viewport: HTMLElement, top: number) {
	// virtua ignores scrolling until its own scroll to the bottom ends, 150ms after it started.
	await new Promise((resolve) => setTimeout(resolve, 200));

	viewport.scrollTo({ top });
	await settle();
}

beforeAll(() => {
	fakeLayout();
});

describe("Chat", () => {
	it("keeps messages while scrolled up and trims once back at the bottom", async () => {
		const { chat, component, viewport } = await render();
		const [oldest] = fill(chat, MAX_MESSAGES);

		await settle();
		await scroll(viewport, 0);

		expect(chat.paused).toBe(true);

		fill(chat, 10);
		await settle();

		expect(chat.messages).toHaveLength(MAX_MESSAGES + 10);
		expect(chat.messages[0]).toBe(oldest);

		await scroll(viewport, Number.MAX_SAFE_INTEGER);

		expect(chat.paused).toBe(false);
		expect(chat.messages.length).toBeLessThanOrEqual(MAX_MESSAGES);

		await unmount(component);
	});

	it("trims again after being unmounted while scrolled up", async () => {
		const { chat, component, viewport } = await render();

		fill(chat, MAX_MESSAGES);
		await settle();
		await scroll(viewport, 0);
		await unmount(component);

		fill(chat, 1);

		expect(chat.paused).toBe(false);
		expect(chat.messages.length).toBeLessThanOrEqual(MAX_MESSAGES);
	});
});
