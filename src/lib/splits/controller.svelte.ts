import { storage } from "#lib/shell/stores.ts";

import type {
	DragData,
	DropData,
	DropTarget,
	Pane,
	SplitDirection,
	SplitDropPosition,
	SplitNode,
	Tab,
} from "./types";
import { bounds, neighbor } from "./geometry";
import * as tree from "./tree";
import { LAYOUT_VERSION } from "./types";

type Point = { x: number; y: number } | undefined;

export class SplitController {
	public focusedPaneId = $state<string | null>(null);

	/**
	 * The focused pane, or the first one while none is, like right after launch.
	 */
	public readonly focused = $derived.by(() => {
		if (!this.root) {
			return null;
		}

		return (this.focusedPaneId && this.pane(this.focusedPaneId)) || tree.firstLeaf(this.root);
	});

	/**
	 * The pane and zone currently highlighted while dragging.
	 */
	public dropTarget = $state<DropTarget | null>(null);

	#drag: DragData | null = null;

	public get root(): SplitNode | null {
		return storage.state.layout?.root ?? null;
	}

	public set root(value: SplitNode | null) {
		storage.state.layout = value ? { version: LAYOUT_VERSION, root: value } : null;
	}

	public pane(id: string): Pane | null {
		return this.root ? tree.findLeaf(this.root, (p) => p.id === id) : null;
	}

	/**
	 * The pane containing the given channel tab, if any.
	 */
	public paneOf(tabId: string): Pane | null {
		return this.root
			? tree.findLeaf(this.root, (p) => p.tabs.some((t) => t.id === tabId))
			: null;
	}

	/**
	 * Ensures the given channel is open as a tab. Activates it if already in the layout; otherwise
	 * opens it in the focused pane, or a new root pane.
	 */
	public ensure(tab: Tab) {
		const existing = this.paneOf(tab.id);

		if (existing) {
			this.#focus(existing, tab.id);
			return;
		}

		if (!this.root) {
			const pane = tree.createPane([tab]);

			this.root = pane;
			this.focusedPaneId = pane.id;

			return;
		}

		const pane = this.focused ?? tree.firstLeaf(this.root);
		pane.tabs.push(tree.createTab(tab));

		this.#focus(pane, tab.id);
	}

	/**
	 * Activates the given tab and focuses its pane.
	 */
	public activate(id: string) {
		const pane = this.paneOf(id);

		if (pane) {
			this.#focus(pane, id);
		}
	}

	/**
	 * Closes the given tab, auto-closing the pane if it becomes empty.
	 */
	public closeTab(id: string) {
		const pane = this.paneOf(id);

		if (pane) {
			this.#removeTab(pane, id);
			this.#closeIfEmpty(pane);
		}
	}

	/**
	 * Splits the given pane, or else the focused one, in the given direction, opening a new empty
	 * pane.
	 */
	public split(paneId: string | null, direction: SplitDirection) {
		this.#insertPane(paneId, direction, tree.createPane());
	}

	/**
	 * Splits the target pane in the given direction, placing the channel in the new sibling and
	 * removing it from its current pane.
	 */
	public splitWithTab(paneId: string, direction: SplitDirection, tab: Tab) {
		const source = this.paneOf(tab.id);

		this.#insertPane(paneId, direction, tree.createPane([this.#take(source, tab)]));
		this.#closeIfEmpty(source);
	}

	/**
	 * Removes the pane from the layout, collapsing its parent split.
	 */
	public closePane(paneId: string) {
		if (!this.root) {
			return;
		}

		this.root = tree.removeLeaf(this.root, paneId);

		if (this.focusedPaneId === paneId) {
			this.focusedPaneId = this.root ? tree.firstLeaf(this.root).id : null;
		}
	}

	/**
	 * Applies new sibling sizes to a split.
	 */
	public resize(splitId: string, [before, after]: number[]) {
		const split = this.root && tree.findSplit(this.root, splitId);

		if (!split) {
			return;
		}

		split.before.size = before;
		split.after.size = after;
	}

	/**
	 * The pane adjacent to `startId` in the given direction, if any.
	 */
	public navigate(startId: string, direction: SplitDirection): string | null {
		if (!this.root) {
			return null;
		}

		return neighbor(bounds(this.root), startId, direction);
	}

	/**
	 * Begins tracking a tab or channel drag.
	 */
	public startDrag(data: DragData) {
		this.#drag = data;
	}

	/**
	 * Recomputes the highlighted drop target for the droppable under the pointer.
	 */
	public updateDropTarget(data: DropData | null, point: Point, element?: Element) {
		if (!this.#drag || !data || this.#isSelfNoop(this.#drag, data.paneId)) {
			this.dropTarget = null;
			return;
		}

		if (data.kind === "pane") {
			this.dropTarget = { paneId: data.paneId, zone: zoneAt(element, point) };
		} else if (data.kind === "tab-bar") {
			// Dropping on the tab bar appends, shown as an insertion indicator
			// after the last tab.
			this.dropTarget = { paneId: data.paneId, zone: "tab-bar" };
		} else {
			// A drop onto a tab relies on the per-tab highlight only.
			this.dropTarget = null;
		}
	}

	/**
	 * Resolves and clears the current drag against the given drop target, using the zone last
	 * highlighted for it.
	 */
	public endDrag(data: DropData | null) {
		const drag = this.#drag;
		const highlighted = this.dropTarget;

		this.#drag = null;
		this.dropTarget = null;

		if (!drag || !data || this.#isSelfNoop(drag, data.paneId)) {
			return;
		}

		const tab: Tab = { id: drag.id, ephemeral: drag.ephemeral };

		if (data.kind === "pane") {
			const zone =
				highlighted?.paneId === data.paneId && highlighted.zone !== "tab-bar"
					? highlighted.zone
					: "center";

			if (zone === "center") {
				this.#moveTab(tab, data.paneId);
			} else {
				this.splitWithTab(data.paneId, zone, tab);
			}
		} else if (drag.paneId === data.paneId) {
			const index = data.index ?? this.pane(data.paneId)?.tabs.length ?? 0;
			this.#reorderTab(drag.id, data.paneId, index);
		} else {
			this.#moveTab(tab, data.paneId, data.index);
		}
	}

	#reorderTab(id: string, paneId: string, index: number) {
		const pane = this.pane(paneId);

		if (!pane) {
			return;
		}

		const from = pane.tabs.findIndex((t) => t.id === id);

		if (from === -1) {
			return;
		}

		const [tab] = pane.tabs.splice(from, 1);

		const dest = Math.max(0, Math.min(index > from ? index - 1 : index, pane.tabs.length));

		pane.tabs.splice(dest, 0, tab);
		this.#focus(pane, id);
	}

	#moveTab(tab: Tab, paneId: string, index?: number) {
		const source = this.paneOf(tab.id);
		const target = this.pane(paneId);

		if (!target) {
			return;
		}

		if (target === source) {
			this.#focus(target, tab.id);
			return;
		}

		target.tabs.splice(index ?? target.tabs.length, 0, this.#take(source, tab));

		this.#focus(target, tab.id);
		this.#closeIfEmpty(source);
	}

	#insertPane(paneId: string | null, direction: SplitDirection, pane: Pane) {
		const targetId = paneId ?? this.focused?.id;

		this.root =
			this.root && targetId ? tree.splitLeaf(this.root, targetId, direction, pane) : pane;
		this.focusedPaneId = pane.id;
	}

	#focus(pane: Pane, tabId: string) {
		pane.active = tabId;
		this.focusedPaneId = pane.id;
	}

	#take(source: Pane | null, tab: Tab): Tab {
		return this.#removeTab(source, tab.id) ?? tree.createTab(tab);
	}

	#removeTab(pane: Pane | null, tabId: string): Tab | null {
		if (!pane) {
			return null;
		}

		const index = pane.tabs.findIndex((t) => t.id === tabId);

		if (index === -1) {
			return null;
		}

		if (pane.active === tabId) {
			pane.active = tree.nextActive(pane.tabs, pane.tabs.toSpliced(index, 1), tabId);
		}

		const [tab] = pane.tabs.splice(index, 1);
		return tab;
	}

	#closeIfEmpty(pane: Pane | null) {
		if (pane && pane.tabs.length === 0) {
			this.closePane(pane.id);
		}
	}

	/**
	 * Dropping a tab back onto its own pane when it's the only tab is a no-op
	 */
	#isSelfNoop(drag: DragData, paneId: string): boolean {
		if (drag.paneId !== paneId) {
			return false;
		}

		return (this.pane(paneId)?.tabs.length ?? 0) <= 1;
	}
}

/**
 * The drop zone under the pointer, against the pane's live bounding rect. An edge splits the pane
 * and `center` moves the tab into it.
 */
function zoneAt(element: Element | undefined, point: Point): SplitDropPosition {
	const rect = point && element?.getBoundingClientRect();

	if (!rect || rect.width === 0 || rect.height === 0) {
		return "center";
	}

	const x = point.x - rect.left;
	const y = point.y - rect.top;

	const hEdge = Math.max(80, rect.width * 0.25);
	const vEdge = Math.max(80, rect.height * 0.25);

	if (x < hEdge) {
		return "left";
	}

	if (x > rect.width - hEdge) {
		return "right";
	}

	if (y < vEdge) {
		return "up";
	}

	if (y > rect.height - vEdge) {
		return "down";
	}

	return "center";
}
