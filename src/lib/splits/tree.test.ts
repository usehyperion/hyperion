import { describe, expect, it } from "vite-plus/test";

import type { Layout, SplitNode, Tab } from "./types.ts";
import { createPane, mapPanes, restore } from "./tree.ts";
import { LAYOUT_VERSION } from "./types.ts";

function tab(id: string, ephemeral?: boolean): Tab<null> {
	return { id, data: null, ephemeral };
}

function split(before: SplitNode<null>, after: SplitNode<null>, ratio = 0.5): SplitNode<null> {
	return { type: "split", id: "split", axis: "horizontal", ratio, before, after };
}

function layout(root: SplitNode<null>): Layout<null> {
	return { version: LAYOUT_VERSION, root };
}

describe("restore", () => {
	it("closes panes that only held ephemeral tabs", () => {
		const kept = createPane([tab("a")]);
		const dropped = createPane([tab("b", true)]);

		expect(restore(layout(split(kept, dropped, 0.4)))).toEqual(kept);
	});

	it("keeps panes that were already empty", () => {
		const root = split(createPane(), createPane([tab("a")]));

		expect(restore(layout(root))).toEqual(root);
	});

	it("shows the next tab when the active one was ephemeral", () => {
		const pane = { ...createPane([tab("a"), tab("b", true), tab("c")]), active: "b" };

		expect(restore(layout(pane))).toMatchObject({ active: "c" });
	});

	it("discards layouts from other versions", () => {
		expect(restore({ version: LAYOUT_VERSION - 1, root: createPane([tab("a")]) })).toBeNull();
	});
});

describe("mapPanes", () => {
	it("gives the space of a removed pane to its sibling and leaves other splits alone", () => {
		const [a, b, c] = [createPane([tab("a")]), createPane([tab("b")]), createPane([tab("c")])];
		const root = split(a, split(b, c, 0.7), 0.3);

		expect(mapPanes(root, (pane) => (pane === b ? null : pane))).toEqual(split(a, c, 0.3));
	});
});
