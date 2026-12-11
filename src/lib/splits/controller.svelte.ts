import type { DropTarget, StackNode } from "svelte-splite";
import {
	activateTab,
	addTab,
	closeTab,
	createLayout,
	dockedStacks,
	findNode,
	findStack,
	findTab,
} from "svelte-splite";

import { storage } from "#lib/shell/stores.ts";

import type { ChannelTab, Layout, SplitDirection } from "./types";
import { createPlaceholder, directionSide, prunePlaceholders } from "./layout";
import { LAYOUT_VERSION } from "./types";

const EMPTY_LAYOUT: Layout = createLayout({ tabs: [] });

export class SplitController {
	public focusedStackId = $state<string | null>(null);

	/**
	 * The focused group if it is still part of the layout, otherwise the first docked group.
	 */
	public readonly focused = $derived.by((): StackNode | null => {
		const focused = this.focusedStackId ? this.stack(this.focusedStackId) : null;
		return focused ?? dockedStacks(this.layout)[0] ?? null;
	});

	/**
	 * The persisted layout, used until the first change.
	 */
	readonly #stored = $derived($state.snapshot(storage.state.layout)?.workspace ?? EMPTY_LAYOUT);

	#layout = $state.raw<Layout | null>(null);

	public get layout(): Layout {
		return this.#layout ?? this.#stored;
	}

	/**
	 * Takes a layout from the workspace. It's saved once the change is committed rather than on
	 * every step of a resize.
	 */
	public set layout(value: Layout) {
		this.#layout = value;
	}

	public stack(id: string): StackNode | null {
		return findStack(this.layout, id)?.stack ?? null;
	}

	/**
	 * The group containing the given tab, if any.
	 */
	public stackOf(tabId: string): StackNode | null {
		return findTab(this.layout, tabId)?.stack ?? null;
	}

	public has(tabId: string) {
		return findTab(this.layout, tabId) !== undefined;
	}

	/**
	 * Ensures the given channel is open as a tab. Activates it if already in the layout; otherwise
	 * opens it in the focused group in place of its placeholder, or in a new root group.
	 */
	public ensure(tab: ChannelTab) {
		if (this.has(tab.id)) {
			this.activate(tab.id);
			return;
		}

		const target: DropTarget | undefined = this.focused
			? { type: "stack", stack: this.focused.id }
			: undefined;

		this.#apply(addTab(this.layout, tab, target), tab.id);
	}

	/**
	 * Activates the given tab and focuses its group.
	 */
	public activate(id: string) {
		this.#apply(activateTab(this.layout, id), id);
	}

	/**
	 * Closes the given tab, closing the group if it becomes empty.
	 */
	public closeTab(id: string) {
		this.#apply(closeTab(this.layout, id));
	}

	/**
	 * Closes the group and all of its tabs.
	 */
	public closeStack(stackId: string) {
		const tabs = this.stack(stackId)?.tabs ?? [];
		this.#apply(tabs.reduce((next, id) => closeTab(next, id), this.layout));
	}

	/**
	 * Splits the given group in the given direction, opening a new group with a placeholder.
	 */
	public split(stackId: string | undefined, direction: SplitDirection) {
		this.splitWithTab(stackId, direction, createPlaceholder());
	}

	/**
	 * Splits the given group in the given direction, moving the tab into the new group.
	 */
	public splitWithTab(stackId: string | undefined, direction: SplitDirection, tab: ChannelTab) {
		// A group in a floating window has no side to split, so split the docked
		// layout instead.
		const node = stackId && findNode(this.layout, stackId) ? stackId : this.layout.root?.id;

		const target: DropTarget | undefined = node
			? { type: "split", node, side: directionSide(direction) }
			: undefined;

		this.#apply(addTab(this.layout, tab, target), tab.id);
	}

	/**
	 * Saves a change made in the workspace, focusing the group of the given tab.
	 */
	public commit(focusTabId?: string) {
		this.#apply(this.layout, focusTabId);
	}

	#apply(next: Layout, focusTabId?: string) {
		this.#layout = prunePlaceholders(next);

		if (focusTabId) {
			this.focusedStackId = this.stackOf(focusTabId)?.id ?? this.focusedStackId;
		}

		storage.state.layout = {
			version: LAYOUT_VERSION,
			workspace: $state.snapshot(this.#layout),
		};
	}
}
