export type SplitAxis = "horizontal" | "vertical";

export type SplitDirection = "up" | "down" | "left" | "right";

export interface Tab<T> {
	/**
	 * Unique across the whole layout.
	 */
	id: string;

	/**
	 * What the tab shows. It's saved with the layout, so it has to be serializable.
	 */
	data: T;

	/**
	 * Whether the tab is dropped from the layout on the next launch.
	 */
	ephemeral?: boolean;
}

/**
 * A leaf node holding an ordered stack of tabs.
 */
export interface Pane<T> {
	readonly type: "pane";
	readonly id: string;
	readonly tabs: Tab<T>[];

	/**
	 * The id of the visible tab, or `null` if the pane is empty.
	 */
	readonly active: string | null;
}

/**
 * A branch node splitting two children along an axis.
 */
export interface Split<T> {
	readonly type: "split";
	readonly id: string;
	readonly axis: SplitAxis;

	/**
	 * The share of the split that `before` takes up, from 0 to 1.
	 */
	readonly ratio: number;
	readonly before: SplitNode<T>;
	readonly after: SplitNode<T>;
}

export type SplitNode<T> = Split<T> | Pane<T>;

export const LAYOUT_VERSION = 3;

/**
 * The persisted split layout.
 */
export interface Layout<T> {
	version: number;
	root: SplitNode<T> | null;
}

/**
 * A place among a pane's tabs. Without an index, a new tab goes last and one that's already in the
 * pane stays where it is.
 */
export interface TabTarget {
	paneId: string;
	index?: number;
}

/**
 * A new pane on one side of an existing one.
 */
export interface EdgeTarget {
	paneId: string;
	direction: SplitDirection;
}

export type DropTarget = TabTarget | EdgeTarget;
