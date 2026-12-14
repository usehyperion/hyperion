import type { Layout, Pane, Split, SplitAxis, SplitDirection, SplitNode, Tab } from "./types";
import { LAYOUT_VERSION } from "./types";

function uid(type: string) {
	return `${type}-${crypto.randomUUID()}`;
}

export function isLeaf(node: SplitNode): node is Pane {
	return node.type === "pane";
}

/**
 * Normalizes a tab into a plain entry of its own, leaving `ephemeral` off entirely when it doesn't
 * apply so it stays out of the persisted layout.
 */
export function createTab({ id, ephemeral }: Tab): Tab {
	return ephemeral ? { id, ephemeral: true } : { id };
}

export function createPane(tabs: Tab[] = [], size = 100): Pane {
	return {
		type: "pane",
		id: uid("pane"),
		size,
		tabs: tabs.map(createTab),
		active: tabs.at(-1)?.id ?? null,
	};
}

export function firstLeaf(node: SplitNode): Pane {
	return isLeaf(node) ? node : firstLeaf(node.before);
}

function findNode<T extends SplitNode>(
	node: SplitNode,
	predicate: (node: SplitNode) => node is T,
): T | null {
	if (predicate(node)) {
		return node;
	}

	return isLeaf(node)
		? null
		: (findNode(node.before, predicate) ?? findNode(node.after, predicate));
}

export function findLeaf(node: SplitNode, predicate: (pane: Pane) => boolean) {
	return findNode(node, (n): n is Pane => isLeaf(n) && predicate(n));
}

export function findSplit(node: SplitNode, id: string) {
	return findNode(node, (n): n is Split => !isLeaf(n) && n.id === id);
}

/**
 * The tab to show once some tabs are removed: the active one if it remains, otherwise the next
 * remaining tab after it, or else the last.
 */
export function nextActive(tabs: Tab[], remaining: Tab[], active: string | null) {
	if (remaining.some((tab) => tab.id === active)) {
		return active;
	}

	const index = tabs.findIndex((tab) => tab.id === active);
	const next = tabs.slice(index + 1).find((tab) => remaining.includes(tab));

	return (next ?? remaining.at(-1))?.id ?? null;
}

function directionAxis(direction: SplitDirection): SplitAxis {
	return direction === "left" || direction === "right" ? "horizontal" : "vertical";
}

/**
 * Replaces the pane `paneId` with a split of it and `newPane`, placing the new pane on the side
 * given by `direction`. The two children share the original pane's slot evenly.
 */
export function splitLeaf(
	root: SplitNode,
	paneId: string,
	direction: SplitDirection,
	newPane: Pane,
): SplitNode {
	const insertBefore = direction === "left" || direction === "up";

	function transform(node: SplitNode): SplitNode {
		if (isLeaf(node)) {
			if (node.id !== paneId) {
				return node;
			}

			const existing = { ...node, size: 50 };
			const added = { ...newPane, size: 50 };

			return {
				type: "split",
				id: uid("split"),
				size: node.size,
				axis: directionAxis(direction),
				before: insertBefore ? added : existing,
				after: insertBefore ? existing : added,
			};
		}

		return {
			...node,
			before: transform(node.before),
			after: transform(node.after),
		};
	}

	return transform(root);
}

/**
 * Replaces every pane with what `transform` returns for it, removing the panes it returns `null`
 * for and collapsing their parent splits so the sibling takes the split's slot.
 */
function mapLeaves(node: SplitNode, transform: (pane: Pane) => Pane | null): SplitNode | null {
	if (isLeaf(node)) {
		return transform(node);
	}

	const before = mapLeaves(node.before, transform);
	const after = mapLeaves(node.after, transform);

	if (before && after) {
		return { ...node, before, after };
	}

	const remaining = before ?? after;
	return remaining && { ...remaining, size: node.size };
}

/**
 * Removes the pane `paneId`, collapsing its parent split so the sibling takes the split's slot.
 */
export function removeLeaf(root: SplitNode, paneId: string) {
	return mapLeaves(root, (pane) => (pane.id === paneId ? null : pane));
}

/**
 * Removes ephemeral tabs from a saved layout, closing any pane that leaves empty. Panes that were
 * already empty are kept.
 */
export function restoreLayout(layout: Layout | null): Layout | null {
	if (layout?.version !== LAYOUT_VERSION || !layout.root) {
		return null;
	}

	const root = mapLeaves(layout.root, (pane) => {
		const tabs = pane.tabs.filter((tab) => !tab.ephemeral);

		if (tabs.length === pane.tabs.length) {
			return pane;
		}

		return tabs.length
			? { ...pane, tabs, active: nextActive(pane.tabs, tabs, pane.active) }
			: null;
	});

	return root ? { ...layout, root } : null;
}
