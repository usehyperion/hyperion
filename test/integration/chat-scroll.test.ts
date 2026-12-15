import { describe, expect, it } from "vite-plus/test";

import type { Channel } from "#lib/models/channel.svelte.ts";
import type { Message } from "#lib/models/message/message.svelte.ts";
import ChatView from "#lib/components/chat/Chat.svelte";
import { Chat, MAX_MESSAGES } from "#lib/models/chat.svelte.ts";
import { render, settle } from "#test/helpers/render.ts";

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

async function renderChat() {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const chat = new Chat({} as unknown as Channel);
	const { target, unmount } = render(ChatView, { chat });

	await settle();

	return { chat, unmount, viewport: target.querySelector<HTMLElement>(".chat")! };
}

async function scroll(viewport: HTMLElement, top: number) {
	// virtua ignores scrolling until its own scroll to the bottom ends, 150ms after it started.
	await new Promise((resolve) => setTimeout(resolve, 200));

	viewport.scrollTo({ top });
	await settle();
}

describe("Chat", () => {
	it("keeps messages while scrolled up and trims once back at the bottom", async () => {
		const { chat, unmount, viewport } = await renderChat();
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

		await unmount();
	});

	it("trims again after being unmounted while scrolled up", async () => {
		const { chat, unmount, viewport } = await renderChat();

		fill(chat, MAX_MESSAGES);
		await settle();
		await scroll(viewport, 0);
		await unmount();

		fill(chat, 1);

		expect(chat.paused).toBe(false);
		expect(chat.messages.length).toBeLessThanOrEqual(MAX_MESSAGES);
	});
});
