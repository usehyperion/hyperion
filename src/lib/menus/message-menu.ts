import { Menu } from "@tauri-apps/api/menu";

import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";

import type { MessageAction } from "./message-actions";
import type { MenuItem } from "./util.ts";
import { messageActions, runAction } from "./message-actions";
import { SEPARATOR } from "./util.ts";

function item(message: UserMessage, action: MessageAction) {
	return {
		text: action.label(),
		enabled: action.enabled(message),
		action: () => void runAction(message, action),
	};
}

export function createMessageMenu(message: UserMessage) {
	const { copy, reply, pin, delete: remove, timeout, ban } = messageActions;

	const items: MenuItem[] = [item(message, copy), SEPARATOR, item(message, reply)];

	if (message.channel.isMod) {
		items.push(
			item(message, pin),
			SEPARATOR,
			item(message, remove),
			item(message, timeout),
			item(message, ban),
		);
	}

	items.push(SEPARATOR, {
		text: "Copy Message ID",
		action: () => void navigator.clipboard.writeText(message.id),
	});

	return Menu.new({ items });
}
