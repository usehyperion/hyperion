import type { DockTab, WorkspaceLayout } from "svelte-splite";

export type SplitDirection = "up" | "down" | "left" | "right";

/**
 * A tab in the workspace. Its id is the id of the channel it shows, or a
 * placeholder id for a group with no channel yet.
 */
export interface ChannelTab extends DockTab {
	/**
	 * Whether the channel was joined ephemerally.
	 */
	ephemeral?: boolean;
}

export type Layout = WorkspaceLayout<ChannelTab>;

export const LAYOUT_VERSION = 3;

/**
 * The persisted split layout.
 */
export interface StoredLayout {
	version: number;
	workspace: Layout;
}

/**
 * A normalized rectangle occupied by a group, used for spatial focus
 * navigation.
 */
export interface Rect {
	id: string;
	x: number;
	y: number;
	width: number;
	height: number;
}
