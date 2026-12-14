import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { storage } from "#lib/shell/stores.ts";

import type { Pane, SplitNode } from "./types.ts";
import { SplitController } from "./controller.svelte.ts";
import { isLeaf } from "./tree.ts";

vi.mock(import("#lib/shell/stores.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	storage: { state: { layout: null } } as unknown as typeof storage,
}));

let splits: SplitController;

beforeEach(() => {
	splits = new SplitController();
	splits.root = null;
});

function asPane(node: SplitNode | null): Pane {
	if (!node || !isLeaf(node)) {
		throw new Error("Expected a pane");
	}

	return node;
}

describe("SplitController", () => {
	it("splits the first pane instead of replacing the layout when nothing is focused", () => {
		splits.ensure({ id: "a" });
		splits.focusedPaneId = null;

		splits.split(null, "right");

		const root = splits.root;

		if (!root || isLeaf(root)) {
			throw new Error("Expected a split");
		}

		expect(asPane(root.before).tabs).toEqual([{ id: "a" }]);
		expect(splits.focusedPaneId).toBe(root.after.id);
	});

	it("closes a pane once its last tab is moved out", () => {
		splits.ensure({ id: "a" });
		splits.split(null, "right");
		splits.ensure({ id: "b" });

		const target = splits.paneOf("a");
		const source = splits.paneOf("b");

		splits.startDrag({ kind: "tab", id: "b", paneId: source?.id });
		splits.endDrag({ kind: "tab-bar", paneId: target?.id ?? "" });

		const root = asPane(splits.root);

		expect(root.id).toBe(target?.id);
		expect(root.tabs.map((tab) => tab.id)).toEqual(["a", "b"]);
		expect(root.active).toBe("b");
	});

	it("activates the next tab when the active one is closed", () => {
		splits.ensure({ id: "a" });
		splits.ensure({ id: "b" });
		splits.ensure({ id: "c" });
		splits.activate("b");

		splits.closeTab("b");

		expect(splits.paneOf("a")?.active).toBe("c");
	});
});
