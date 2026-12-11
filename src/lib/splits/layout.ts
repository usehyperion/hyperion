import type { Side } from "svelte-splite";
import { closeTab, normalize, stacks } from "svelte-splite";

import type { Channel } from "#lib/models/channel.svelte.ts";

import type { ChannelTab, Layout, SplitDirection, StoredLayout } from "./types";
import { LAYOUT_VERSION } from "./types";

const PLACEHOLDER_PREFIX = "placeholder:";

const DIRECTION_SIDE: Record<SplitDirection, Side> = {
	up: "top",
	down: "bottom",
	left: "left",
	right: "right",
};

/**
 * The type of the data carried by a channel dragged from the sidebar.
 */
export const CHANNEL_MIME = "application/x-hyperion-channel";

export function directionSide(direction: SplitDirection): Side {
	return DIRECTION_SIDE[direction];
}

export function isPlaceholder(id: string) {
	return id.startsWith(PLACEHOLDER_PREFIX);
}

/**
 * Creates a tab that holds a group open until a channel takes its place, since the workspace
 * removes groups without tabs.
 */
export function createPlaceholder(): ChannelTab {
	return { id: `${PLACEHOLDER_PREFIX}${crypto.randomUUID()}`, title: "New tab" };
}

/**
 * Creates the tab of a channel, leaving `ephemeral` off entirely when it doesn't apply so it stays
 * out of the persisted layout.
 */
export function createTab(channel: Channel): ChannelTab {
	const tab = { id: channel.id, title: channel.user.displayName };
	return channel.ephemeral ? { ...tab, ephemeral: true } : tab;
}

/**
 * Closes the placeholders of groups that have other tabs, so a placeholder only ever fills an
 * otherwise empty group.
 */
export function prunePlaceholders(layout: Layout): Layout {
	const ids = stacks(layout)
		.toArray()
		.flatMap(({ stack }) => (stack.tabs.length > 1 ? stack.tabs.filter(isPlaceholder) : []));

	return ids.reduce((next, id) => closeTab(next, id), layout);
}

/**
 * Drops layouts from other versions and the tabs of ephemeral channels, which aren't kept across
 * launches.
 */
export function restoreLayout(stored: StoredLayout | null): StoredLayout | null {
	if (stored?.version !== LAYOUT_VERSION) {
		return null;
	}

	const workspace = normalize(stored.workspace);
	const ephemeral = Object.values(workspace.tabs).filter((tab) => tab.ephemeral);

	return {
		...stored,
		workspace: ephemeral.reduce((next, tab) => closeTab(next, tab.id), workspace),
	};
}
