import { describe, expect, it } from "vite-plus/test";

import type { Layout, Pane, Split, SplitNode } from "./types.ts";
import { createPane, isLeaf, removeLeaf, restoreLayout, splitLeaf } from "./tree.ts";
import { LAYOUT_VERSION } from "./types.ts";

function split(before: SplitNode, after: SplitNode, size = 100): Split {
	return { type: "split", id: "split", size, axis: "horizontal", before, after };
}

function asSplit(node: SplitNode | null | undefined): Split {
	if (!node || isLeaf(node)) {
		throw new Error("Expected a split");
	}

	return node;
}

function asPane(node: SplitNode | null | undefined): Pane {
	if (!node || !isLeaf(node)) {
		throw new Error("Expected a pane");
	}

	return node;
}

function layout(root: SplitNode): Layout {
	return { version: LAYOUT_VERSION, root };
}

describe("restoreLayout", () => {
	it("closes panes left empty by ephemeral tabs, giving their slot to the sibling", () => {
		const kept = createPane([{ id: "a" }], 30);
		const ephemeral = createPane([{ id: "b", ephemeral: true }], 70);

		const restored = restoreLayout(layout(split(kept, ephemeral, 40)));

		expect(restored?.root).toMatchObject({ id: kept.id, size: 40 });
	});

	it("keeps panes that were already empty", () => {
		const empty = createPane();
		const restored = restoreLayout(layout(split(empty, createPane([{ id: "a" }]))));

		expect(asSplit(restored?.root).before).toMatchObject({ id: empty.id });
	});

	it("activates the next remaining tab when the active one is removed", () => {
		const pane: Pane = {
			...createPane([{ id: "a" }, { id: "b", ephemeral: true }, { id: "c" }]),
			active: "b",
		};

		expect(asPane(restoreLayout(layout(pane))?.root).active).toBe("c");
	});

	it("discards layouts from other versions", () => {
		expect(restoreLayout({ version: LAYOUT_VERSION - 1, root: createPane() })).toBeNull();
	});
});

describe("splitLeaf", () => {
	it("places the new pane on the side of the direction, sharing the original slot", () => {
		const original = createPane([{ id: "a" }], 60);
		const added = createPane();

		const root = asSplit(splitLeaf(original, original.id, "up", added));

		expect(root).toMatchObject({ axis: "vertical", size: 60 });
		expect(root.before).toMatchObject({ id: added.id, size: 50 });
		expect(root.after).toMatchObject({ id: original.id, size: 50 });
	});
});

describe("removeLeaf", () => {
	it("collapses the parent split into the sibling", () => {
		const a = createPane([{ id: "a" }]);
		const b = createPane([{ id: "b" }]);
		const c = createPane([{ id: "c" }]);

		const root = asSplit(removeLeaf(split(a, split(b, c, 70), 100), b.id));

		expect(root.before).toMatchObject({ id: a.id });
		expect(root.after).toMatchObject({ id: c.id, size: 70 });
	});

	it("leaves nothing when removing the only pane", () => {
		const pane = createPane();

		expect(removeLeaf(pane, pane.id)).toBeNull();
	});
});
