import type { SerializedDockview } from "dockview";

export type SplitDirection = "up" | "down" | "left" | "right";

/**
 * A channel tab. Its id is the id of the channel it shows.
 */
export interface ChannelTab {
	id: string;
	title: string;

	/**
	 * Whether the channel was joined ephemerally.
	 */
	ephemeral?: boolean;
}

/**
 * A group of tabs as of the last layout change.
 */
export interface TabGroup {
	id: string;

	/**
	 * The ids of the tabs in tab order.
	 */
	tabs: string[];

	/**
	 * The id of the visible tab.
	 */
	active: string | null;
}

export const LAYOUT_VERSION = 4;

/**
 * The persisted split layout.
 */
export interface StoredLayout {
	version: number;
	workspace: SerializedDockview;
}
