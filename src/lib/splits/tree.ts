import type { EdgeTarget, Layout, Pane, SplitNode, Tab, TabTarget } from "./types";
import { LAYOUT_VERSION } from "./types";

export function createPane<T>(tabs: Tab<T>[] = []): Pane<T> {
	return {
		type: "pane",
		id: crypto.randomUUID(),
		tabs,
		active: tabs.at(-1)?.id ?? null,
	};
}

/**
 * Replaces each pane of `node` with the value from `transform`. A pane it returns `null` for is
 * removed, and its sibling takes the place of their split.
 */
export function mapPanes<T>(
	node: SplitNode<T>,
	transform: (pane: Pane<T>) => SplitNode<T> | null,
): SplitNode<T> | null {
	if (node.type === "pane") {
		return transform(node);
	}

	const before = mapPanes(node.before, transform);
	const after = mapPanes(node.after, transform);

	return before && after ? { ...node, before, after } : (before ?? after);
}

/**
 * Keeps the tabs that match `predicate`. If the active tab is removed, the next remaining one after
 * it takes over, or else the last. Returns `null` if that leaves the pane empty.
 */
export function filterTabs<T>(pane: Pane<T>, predicate: (tab: Tab<T>) => boolean): Pane<T> | null {
	const tabs = pane.tabs.filter(predicate);

	if (tabs.length === pane.tabs.length) {
		return pane;
	}

	if (!tabs.length) {
		return null;
	}

	const index = pane.tabs.findIndex((tab) => tab.id === pane.active);
	const active = pane.tabs.slice(index).find((tab) => tabs.includes(tab)) ?? tabs.at(-1);

	return { ...pane, tabs, active: active?.id ?? null };
}

/**
 * Puts the tab among a pane's tabs, taking it out of the pane it was in.
 */
export function placeTab<T>(root: SplitNode<T>, tab: Tab<T>, { paneId, index }: TabTarget) {
	return mapPanes(root, (pane) => {
		const rest = pane.tabs.filter((t) => t.id !== tab.id);

		if (pane.id !== paneId) {
			return filterTabs(pane, (t) => t.id !== tab.id);
		}

		const from = pane.tabs.findIndex((t) => t.id === tab.id);
		let to = index ?? (from === -1 ? rest.length : from);

		// The index counts the tab itself, which is no longer in front of it.
		if (index !== undefined && from !== -1 && from < index) {
			to--;
		}

		return { ...pane, tabs: rest.toSpliced(to, 0, tab), active: tab.id };
	});
}

/**
 * Puts a new pane beside an existing one, sharing its space evenly.
 */
export function splitPane<T>(
	root: SplitNode<T>,
	added: Pane<T>,
	{ paneId, direction }: EdgeTarget,
) {
	const first = direction === "left" || direction === "up";

	return mapPanes(root, (pane) => {
		if (pane.id !== paneId) {
			return pane;
		}

		return {
			type: "split",
			id: crypto.randomUUID(),
			axis: direction === "left" || direction === "right" ? "horizontal" : "vertical",
			ratio: 0.5,
			before: first ? added : pane,
			after: first ? pane : added,
		};
	});
}

export function setRatio<T>(node: SplitNode<T>, splitId: string, ratio: number): SplitNode<T> {
	if (node.type === "pane") {
		return node;
	}

	if (node.id === splitId) {
		return { ...node, ratio };
	}

	return {
		...node,
		before: setRatio(node.before, splitId, ratio),
		after: setRatio(node.after, splitId, ratio),
	};
}

export function restore<T>(layout: Layout<T> | null) {
	if (layout?.version !== LAYOUT_VERSION || !layout.root) {
		return null;
	}

	return mapPanes(layout.root, (pane) => filterTabs(pane, (tab) => !tab.ephemeral));
}
