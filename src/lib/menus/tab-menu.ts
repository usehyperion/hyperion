import { Menu } from "@tauri-apps/api/menu";

import type { ChannelTab } from "#lib/splits/tabs.ts";
import type { SplitDirection } from "#lib/splits/types.ts";
import { app } from "#lib/app.svelte.ts";

import type { MenuItem } from "./util.ts";
import { SEPARATOR } from "./util.ts";

export function createTabMenu(tab: ChannelTab) {
	const pane = app.splits.paneOf(tab.id);
	const others = pane?.tabs.filter(({ id }) => id !== tab.id) ?? [];

	function splitItem(text: string, direction: SplitDirection): MenuItem {
		return {
			text,
			enabled: others.length > 0,
			action: () => pane && app.splits.open(tab, { paneId: pane.id, direction }),
		};
	}

	const items: MenuItem[] = [
		{
			text: "Close",
			accelerator: "CmdOrCtrl+W",
			action: () => app.splits.closeTab(tab.id),
		},
		{
			text: "Close Others",
			enabled: others.length > 0,
			action: () => {
				for (const { id } of others) {
					app.splits.closeTab(id);
				}
			},
		},
		SEPARATOR,
		splitItem("Split Up", "up"),
		splitItem("Split Down", "down"),
		splitItem("Split Left", "left"),
		splitItem("Split Right", "right"),
	];

	return Menu.new({ items });
}
