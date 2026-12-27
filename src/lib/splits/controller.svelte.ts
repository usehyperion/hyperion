import { bindDrag, dragThreshold } from "@ui-sdk/core";

import type { SplitFrame } from "./geometry";
import type { DropTarget, Layout, SplitDirection, SplitNode, Tab } from "./types";
import { edgeAt, measure, neighbor } from "./geometry";
import * as tree from "./tree";
import { LAYOUT_VERSION } from "./types";

const MIN_RATIO = 0.1;

export interface SplitOptions<T> {
	/**
	 * Called with the new layout after every change, but not while a split is still being resized.
	 */
	onChange?: (layout: Layout<T>) => void;

	/**
	 * Called with the tabs that were closed, but not with ones that only moved.
	 */
	onClose?: (tabs: Tab<T>[]) => void;
}

export interface DragOptions {
	/**
	 * Called at most once per frame while the tab is dragged, wherever the pointer is.
	 */
	onMove?: (event: PointerEvent) => void;
}

interface Drag<T> {
	tab: Tab<T>;
	x: number;
	y: number;
	target: DropTarget | null;
}

interface Resize {
	splitId: string;
	ratio: number;
}

export class SplitController<T> {
	#root = $state.raw<SplitNode<T> | null>(null);
	#resize = $state.raw<Resize | null>(null);

	readonly #geometry = $derived.by(() => {
		if (!this.#root || !this.#resize) {
			return measure(this.#root);
		}

		return measure(tree.setRatio(this.#root, this.#resize.splitId, this.#resize.ratio));
	});

	public readonly panes = $derived(this.#geometry.panes.map(({ pane }) => pane));

	#focusedId = $state<string | null>(null);

	/**
	 * The focused pane, or the first one while there is none, such as after launch.
	 */
	public readonly focused = $derived(
		this.panes.find((pane) => pane.id === this.#focusedId) ?? this.panes[0] ?? null,
	);

	/**
	 * Attached by the layout to the element that the panes fill.
	 */
	public readonly attach = (element: HTMLElement) => {
		this.#element = element;

		return () => {
			this.#element = null;
		};
	};

	readonly #options: SplitOptions<T>;

	#drag = $state.raw<Drag<T> | null>(null);
	#element: HTMLElement | null = null;

	public constructor(options: SplitOptions<T> = {}) {
		this.#options = options;
	}

	/**
	 * Where every pane and split is, including a resize in progress.
	 */
	public get geometry() {
		return this.#geometry;
	}

	/**
	 * The tab being dragged, where the pointer is, and where the tab would be dropped.
	 */
	public get drag() {
		return this.#drag;
	}

	public pane(id: string) {
		return this.panes.find((pane) => pane.id === id) ?? null;
	}

	/**
	 * The pane that has the tab, if it's open.
	 */
	public paneOf(tabId: string) {
		return this.panes.find((pane) => pane.tabs.some((tab) => tab.id === tabId)) ?? null;
	}

	/**
	 * Shows the tab. If it's already open, it's moved to the target, or only activated without one.
	 * Otherwise it's added at the target, or to the focused pane.
	 */
	public open(tab: Tab<T>, target?: DropTarget) {
		const source = this.paneOf(tab.id);
		const current = source?.tabs.find((t) => t.id === tab.id) ?? tab;
		const pane = (target && this.pane(target.paneId)) ?? source ?? this.focused;

		if (!this.#root || !pane) {
			const added = tree.createPane([current]);
			this.#commit(added, added.id);
		} else if (target && "direction" in target && target.paneId === pane.id) {
			const added = tree.createPane([current]);
			const split = tree.splitPane(this.#root, added, target);

			const root =
				split &&
				tree.mapPanes(split, (p) =>
					p.id === added.id ? p : tree.filterTabs(p, (t) => t.id !== tab.id),
				);

			this.#commit(root, added.id);
		} else {
			const index = target && "index" in target ? target.index : undefined;
			this.#commit(tree.placeTab(this.#root, current, { paneId: pane.id, index }), pane.id);
		}
	}

	/**
	 * Shows an open tab and focuses its pane.
	 */
	public activate(tabId: string) {
		const tab = this.paneOf(tabId)?.tabs.find((t) => t.id === tabId);

		if (tab) {
			this.open(tab);
		}
	}

	/**
	 * Shows the tab that many places after the visible one in the focused pane, wrapping around.
	 */
	public cycle(offset: number) {
		const pane = this.focused;

		if (pane?.active) {
			const index = pane.tabs.findIndex((tab) => tab.id === pane.active);
			this.activate(pane.tabs.at((index + offset) % pane.tabs.length)!.id);
		}
	}

	/**
	 * Closes the tab and its pane too if it would leave it empty.
	 */
	public closeTab(tabId: string) {
		const tab = this.paneOf(tabId)?.tabs.find((t) => t.id === tabId);

		if (this.#root && tab) {
			this.#commit(
				tree.mapPanes(this.#root, (pane) => tree.filterTabs(pane, (t) => t !== tab)),
			);

			this.#options.onClose?.([tab]);
		}
	}

	/**
	 * Opens an empty pane beside the given one, or else the focused one.
	 */
	public split(direction: SplitDirection, paneId = this.focused?.id) {
		const added = tree.createPane<T>();

		this.#commit(
			this.#root && paneId ? tree.splitPane(this.#root, added, { paneId, direction }) : added,
			added.id,
		);
	}

	public closePane(paneId: string) {
		const pane = this.pane(paneId);

		if (this.#root && pane) {
			this.#commit(tree.mapPanes(this.#root, (p) => (p === pane ? null : p)));
			this.#options.onClose?.(pane.tabs);
		}
	}

	public focus(paneId: string) {
		this.#focusedId = paneId;
	}

	/**
	 * Moves focus to the pane beside the focused one. Returns a boolean indicating if there was a
	 * neighbor to focus.
	 */
	public navigate(direction: SplitDirection) {
		const pane = this.focused && neighbor(this.#geometry.panes, this.focused.id, direction);

		if (!pane) {
			return false;
		}

		this.focus(pane.id);
		this.#element?.querySelector<HTMLElement>(`[data-split-content="${pane.id}"]`)?.focus();

		return true;
	}

	/**
	 * Follows the press until it's released, then opens the tab where it was dropped. The tab can
	 * be one that isn't open yet. Call it from a `pointerdown` listener. If a press doesn't move
	 * then it behaves like a click. Resolves to where the tab was dropped, or `null` if it wasn't.
	 */
	public startDrag(event: PointerEvent, tab: Tab<T>, { onMove }: DragOptions = {}) {
		return new Promise<DropTarget | null>((resolve) => {
			if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) {
				resolve(null);
				return;
			}

			preventSelection();

			bindDrag(event.currentTarget, event, {
				threshold: dragThreshold,
				cancelOnEscape: true,
				onMove: ({ x, y, event: move }) => {
					this.#drag = { tab, x, y, target: this.#targetAt(x, y, tab.id) };
					onMove?.(move);
				},
				onEnd: (_event, canceled) => {
					const target = canceled ? null : (this.#drag?.target ?? null);
					this.#drag = null;

					if (target) {
						this.open(tab, target);
					}

					resolve(target);
				},
			});
		});
	}

	public startResize(event: PointerEvent, { split, rect }: SplitFrame<T>) {
		if (event.button !== 0 || !this.#element || !(event.currentTarget instanceof HTMLElement)) {
			return;
		}

		const bounds = this.#element.getBoundingClientRect();

		preventSelection();

		bindDrag(event.currentTarget, event, {
			cancelOnEscape: true,
			onMove: ({ x, y }) => {
				const ratio =
					split.axis === "horizontal"
						? ((x - bounds.left) / bounds.width - rect.left) / rect.width
						: ((y - bounds.top) / bounds.height - rect.top) / rect.height;

				this.#resize = { splitId: split.id, ratio: clampRatio(ratio) };
			},
			onEnd: (_event, canceled) => {
				const resize = this.#resize;
				this.#resize = null;

				if (resize && !canceled) {
					this.resize(resize.splitId, resize.ratio);
				}
			},
		});
	}

	public resize(splitId: string, ratio: number) {
		if (this.#root) {
			this.#commit(tree.setRatio(this.#root, splitId, clampRatio(ratio)));
		}
	}

	/**
	 * Replaces the layout with a saved one, without the ephemeral tabs.
	 */
	public load(layout: Layout<T> | null) {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		this.#root = tree.restore($state.snapshot(layout) as Layout<T> | null);
	}

	public toJSON(): Layout<T> {
		return { version: LAYOUT_VERSION, root: this.#root };
	}

	#commit(root: SplitNode<T> | null, focusedId = this.#focusedId) {
		this.#root = root;
		this.#focusedId = focusedId;
		this.#options.onChange?.(this.toJSON());
	}

	#targetAt(x: number, y: number, tabId: string): DropTarget | null {
		const bounds = this.#element?.getBoundingClientRect();

		if (!this.#element || !bounds) {
			return null;
		}

		const left = (x - bounds.left) / bounds.width;
		const top = (y - bounds.top) / bounds.height;

		const frame = this.#geometry.panes.find(
			({ rect }) =>
				left >= rect.left &&
				left < rect.left + rect.width &&
				top >= rect.top &&
				top < rect.top + rect.height,
		);

		if (!frame) {
			return null;
		}

		const { id: paneId, tabs } = frame.pane;

		// Dropping a pane's only tab on itself would change nothing.
		if (tabs.length === 1 && tabs[0].id === tabId) {
			return null;
		}

		const list = this.#element.querySelector(`[data-split-tabs="${paneId}"]`);
		const bottom = list?.getBoundingClientRect().bottom ?? 0;

		if (list && y < bottom) {
			const index = [...list.querySelectorAll("[role=tab]")].findIndex((element) => {
				const box = element.getBoundingClientRect();
				return x < box.left + box.width / 2;
			});

			return { paneId, index: index === -1 ? tabs.length : index };
		}

		const box = {
			left: bounds.left + frame.rect.left * bounds.width,
			top: bottom,
			width: frame.rect.width * bounds.width,
			height: bounds.top + (frame.rect.top + frame.rect.height) * bounds.height - bottom,
		};

		const direction = edgeAt(box, x, y);
		return direction ? { paneId, direction } : { paneId };
	}
}

function preventSelection() {
	const press = new AbortController();
	const { signal } = press;

	document.addEventListener("selectstart", (event) => event.preventDefault(), { signal });
	document.addEventListener("pointerup", () => press.abort(), { signal });
	document.addEventListener("pointercancel", () => press.abort(), { signal });
}

function clampRatio(ratio: number) {
	return Math.min(Math.max(ratio, MIN_RATIO), 1 - MIN_RATIO);
}
