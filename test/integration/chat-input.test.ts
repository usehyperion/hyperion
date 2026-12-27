import { describe, expect, it } from "vite-plus/test";

import { app } from "#lib/app.svelte.ts";
import ChatInput from "#lib/components/chat/ChatInput.svelte";
import { User } from "#lib/models/user.svelte.ts";
import { render, settle } from "#test/helpers/render.ts";

async function renderInput() {
	const user = User.partial(app.twitch, { id: "1", login: "a", name: "A" }, "#ffffff");
	const { chat } = app.channels.add(user);

	chat.history.length = 0;
	chat.history.push("sent earlier");
	chat.value = "draft";

	const { target, unmount } = render(ChatInput, { chat });
	await settle();

	return {
		chat,
		unmount,
		editor: target.querySelector<HTMLElement>(".chat-input")!,
	};
}

async function press(editor: HTMLElement, init: KeyboardEventInit) {
	const event = new KeyboardEvent("keydown", {
		...init,
		bubbles: true,
		cancelable: true,
	});

	editor.dispatchEvent(event);
	await settle();

	return event;
}

describe("ChatInput", () => {
	it("recalls the last message with the up arrow", async () => {
		const { chat, editor, unmount } = await renderInput();

		await press(editor, { key: "ArrowUp" });

		expect(chat.value).toBe("sent earlier");
		await unmount();
	});

	it.each(["ctrlKey", "metaKey", "altKey"])(
		"leaves the draft and the cursor movement alone with %s held",
		async (modifier) => {
			const { chat, editor, unmount } = await renderInput();

			const event = await press(editor, { key: "ArrowUp", [modifier]: true });

			expect(chat.value).toBe("draft");
			expect(event.defaultPrevented).toBe(false);
			await unmount();
		},
	);
});
