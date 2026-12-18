import { Menu } from "@tauri-apps/api/menu";

import type { Channel } from "#lib/models/channel.svelte.ts";
import type { SplitDirection } from "#lib/splits/types.ts";
import { app } from "#lib/app.svelte.ts";

import type { MenuItem } from "./util.ts";
import { SEPARATOR } from "./util.ts";

function splitItem(channel: Channel, direction: SplitDirection) {
	return {
		id: `split-${direction}`,
		text: `Split ${direction.charAt(0).toUpperCase() + direction.slice(1)}`,
		enabled: app.splits.focused !== null && app.splits.paneOf(channel.id) === null,
		action: () => void app.openSplit(channel, direction),
	};
}

export function createChannelMenu(channel: Channel) {
	const items: MenuItem[] = [
		{
			id: "join",
			text: "Join",
			enabled: channel.status === "idle",
			action: () => void app.open(channel),
		},
		{
			id: "leave",
			text: "Leave",
			enabled: channel.status === "joining" || channel.status === "joined",
			action: () => void app.leave(channel),
		},
		{
			id: "pin",
			text: "Pin",
			accelerator: "CmdOrCtrl+P",
			enabled: !channel.ephemeral && channel.id !== app.user?.id,
			checked: channel.pinned,
			action: () => channel.setPinned(!channel.pinned),
		},
		SEPARATOR,
		splitItem(channel, "up"),
		splitItem(channel, "down"),
		splitItem(channel, "left"),
		splitItem(channel, "right"),
	];

	if (channel.ephemeral) {
		items.push(SEPARATOR, {
			id: "remove",
			text: "Remove",
			action: () => void app.remove(channel),
		});
	}

	items.push(SEPARATOR, {
		id: "copy-id",
		text: "Copy Channel ID",
		action: () => void navigator.clipboard.writeText(channel.id),
	});

	return Menu.new({ items });
}
