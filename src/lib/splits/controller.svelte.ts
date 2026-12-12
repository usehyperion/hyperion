import type {
	DockviewApi,
	DockviewGroupPanel,
	Direction,
	DockviewIDisposable,
	Position,
} from "dockview";
import { directionToPosition, positionToDirection } from "dockview";
import { untrack } from "svelte";

import { log } from "#lib/log.ts";
import { storage } from "#lib/shell/stores.ts";

import type { ChannelTab, SplitDirection, TabGroup } from "./types";
import { toDirection } from "./layout";
import { LAYOUT_VERSION } from "./types";

type Action = (api: DockviewApi) => void;

export class SplitController {
	#focusedGroupId = $state<string | null>(null);

	/**
	 * The groups as of the last change, kept for when no workspace is mounted.
	 */
	#groups = $state.raw<TabGroup[]>([]);

	/**
	 * The focused group, or the first group if none has focus.
	 */
	public readonly focused = $derived.by(
		() =>
			this.#groups.find((group) => group.id === this.#focusedGroupId) ??
			this.#groups[0] ??
			null,
	);

	#api: DockviewApi | null = null;
	#subscriptions: DockviewIDisposable[] = [];

	/**
	 * Changes made while no workspace is mounted, applied once one is.
	 */
	#pending: Action[] = [];
	#restored = false;

	public group(id: string): TabGroup | null {
		return this.#groups.find((group) => group.id === id) ?? null;
	}

	public has(tabId: string) {
		return this.#groups.some((group) => group.tabs.includes(tabId));
	}

	/**
	 * Takes over a mounted workspace, restoring the saved layout and applying the changes made
	 * while none was mounted.
	 */
	public attach(api: DockviewApi) {
		this.#api = api;
		this.#restore(api);

		for (const action of this.#pending.splice(0)) {
			action(api);
		}

		this.#subscriptions = [
			api.onDidLayoutChange(() => this.#sync()),
			api.onDidActiveGroupChange(() => this.#sync()),
			api.onDidActivePanelChange(() => this.#sync()),
		];

		this.#sync();
	}

	public detach() {
		for (const subscription of this.#subscriptions) {
			subscription.dispose();
		}

		this.#subscriptions = [];
		this.#api = null;
	}

	/**
	 * Ensures the given channel is open as a tab. Activates it if already in the layout; otherwise
	 * opens it in the focused group.
	 */
	public ensure(tab: ChannelTab) {
		this.#run((api) => {
			const panel = api.getPanel(tab.id);

			if (panel) {
				panel.api.setActive();
			} else {
				this.#place(api, tab, api.activeGroup, "within");
			}
		});
	}

	public activate(id: string) {
		this.#run((api) => api.getPanel(id)?.api.setActive());
	}

	/**
	 * Closes the given tab, closing the group if it becomes empty.
	 */
	public closeTab(id: string) {
		this.#run((api) => api.getPanel(id)?.api.close());
	}

	/**
	 * Closes the group and all of its tabs.
	 */
	public closeGroup(id: string) {
		this.#run((api) => api.getGroup(id)?.api.close());
	}

	/**
	 * Opens an empty group beside the given one, or at the edge of the layout.
	 */
	public split(groupId: string | undefined, direction: SplitDirection) {
		this.#run((api) => {
			const reference = this.#dockedGroup(api, groupId);

			const group = reference
				? api.addGroup({ referenceGroup: reference, direction: toDirection(direction) })
				: api.addGroup({ direction: toDirection(direction) });

			group.api.setActive();
		});
	}

	/**
	 * Splits the given group in the given direction, moving the tab into the new group.
	 */
	public splitWithTab(groupId: string | undefined, direction: SplitDirection, tab: ChannelTab) {
		this.#run((api) =>
			this.#place(api, tab, this.#dockedGroup(api, groupId), toDirection(direction)),
		);
	}

	/**
	 * Places a channel dropped on the workspace.
	 */
	public drop(
		tab: ChannelTab,
		group: DockviewGroupPanel | undefined,
		position: Position,
		index?: number,
	) {
		this.#run((api) => this.#place(api, tab, group, positionToDirection(position), index));
	}

	/**
	 * Focuses the group next to the focused one. Returns whether there was one.
	 */
	public navigate(direction: SplitDirection) {
		const group = this.#api?.activeGroup;
		const next = group && this.#api?.adjacentGroupInDirection(group, direction);

		next?.api.setActive();
		return next !== undefined;
	}

	#run(action: Action) {
		if (this.#api) {
			action(this.#api);
		} else {
			this.#pending.push(action);
		}
	}

	#place(
		api: DockviewApi,
		tab: ChannelTab,
		group: DockviewGroupPanel | undefined,
		direction: Direction,
		index?: number,
	) {
		const panel = api.getPanel(tab.id);

		if (panel) {
			panel.api.moveTo({
				group,
				position: directionToPosition(direction),
				index,
			});

			return;
		}

		let position;

		if (group) {
			position = { referenceGroup: group, direction, index };
		} else if (direction !== "within") {
			position = { direction };
		}

		api.addPanel({
			id: tab.id,
			title: tab.title,
			component: "channel",
			// Kept in the params so it's saved with the layout.
			params: tab.ephemeral ? { ephemeral: true } : undefined,
			position,
		});
	}

	/**
	 * The given group if it's docked, since a floating group has no sides to split.
	 */
	#dockedGroup(api: DockviewApi, id: string | undefined) {
		const group = api.groups.find((group) => group.id === id);
		return group?.api.location.type === "grid" ? group : undefined;
	}

	#restore(api: DockviewApi) {
		// Untracked since syncing writes the stored layout, which would otherwise
		// rerun the effect attaching the workspace forever.
		const workspace = untrack(() => $state.snapshot(storage.state.layout?.workspace));

		if (workspace) {
			try {
				api.fromJSON(workspace);
			} catch (error) {
				log.warn("Failed to restore the split layout", error);
				api.clear();
			}
		}

		if (this.#restored) {
			return;
		}
		this.#restored = true;

		// Ephemeral channels aren't kept across launches.
		for (const panel of api.panels.filter((panel) => panel.params?.ephemeral)) {
			panel.api.close();
		}
	}

	#sync() {
		const api = this.#api;

		if (!api) {
			return;
		}

		this.#groups = api.groups.map((group) => ({
			id: group.id,
			tabs: group.panels.map((panel) => panel.id),
			active: group.activePanel?.id ?? null,
		}));

		this.#focusedGroupId = api.activeGroup?.id ?? null;
		storage.state.layout = { version: LAYOUT_VERSION, workspace: api.toJSON() };
	}
}
