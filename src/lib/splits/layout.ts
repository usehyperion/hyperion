import type { Direction } from "dockview";

import type { Channel } from "#lib/models/channel.svelte.ts";

import type { ChannelTab, SplitDirection, StoredLayout } from "./types";
import { LAYOUT_VERSION } from "./types";

const DIRECTIONS: Record<SplitDirection, Direction> = {
	up: "above",
	down: "below",
	left: "left",
	right: "right",
};

/**
 * The type of the data carried by a channel dragged from the sidebar.
 */
export const CHANNEL_MIME = "application/x-hyperion-channel";

export function toDirection(direction: SplitDirection): Direction {
	return DIRECTIONS[direction];
}

export function createTab(channel: Channel): ChannelTab {
	const tab = { id: channel.id, title: channel.user.displayName };
	return channel.ephemeral ? { ...tab, ephemeral: true } : tab;
}

/**
 * Drops layouts from other versions.
 */
export function restoreLayout(stored: StoredLayout | null): StoredLayout | null {
	return stored?.version === LAYOUT_VERSION ? stored : null;
}
