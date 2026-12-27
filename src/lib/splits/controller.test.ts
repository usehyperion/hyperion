import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { SplitOptions } from "./controller.svelte.ts";
import type { Tab } from "./types.ts";
import { SplitController } from "./controller.svelte.ts";

const onChange = vi.fn<NonNullable<SplitOptions<null>["onChange"]>>();
const onClose = vi.fn<NonNullable<SplitOptions<null>["onClose"]>>();

let splits: SplitController<null>;

beforeEach(() => {
	splits = new SplitController({ onChange, onClose });
});

function tab(id: string): Tab<null> {
	return { id, data: null };
}

function ids() {
	return splits.panes.map((pane) => pane.tabs.map((t) => t.id).join(""));
}

describe("SplitController", () => {
	it("splits the first pane when none was focused since launch", () => {
		splits.open(tab("a"));

		const restored = new SplitController<null>();
		restored.load(splits.toJSON());
		restored.split("right");

		expect(restored.panes.map((pane) => pane.tabs.length)).toEqual([1, 0]);
		expect(restored.focused).toBe(restored.panes[1]);
	});

	it("closes a pane once its last tab is moved out, without reporting it as closed", () => {
		splits.open(tab("a"));
		splits.split("right");
		splits.open(tab("b"));

		splits.open(tab("b"), { paneId: splits.panes[0].id, index: 0 });

		expect(ids()).toEqual(["ba"]);
		expect(splits.focused?.active).toBe("b");
		expect(onClose).not.toHaveBeenCalled();
	});

	it("moves a tab within its pane to the place it was dropped at", () => {
		for (const id of ["a", "b", "c", "d"]) {
			splits.open(tab(id));
		}

		const paneId = splits.panes[0].id;

		splits.open(tab("a"), { paneId, index: 2 });
		expect(ids()).toEqual(["bacd"]);

		splits.open(tab("d"), { paneId, index: 0 });
		expect(ids()).toEqual(["dbac"]);

		splits.open(tab("b"), { paneId });
		expect(ids()).toEqual(["dbac"]);
	});

	it("splits a pane with one of its own tabs", () => {
		splits.open(tab("a"));
		splits.open(tab("b"));

		splits.open(tab("b"), { paneId: splits.panes[0].id, direction: "left" });

		expect(ids()).toEqual(["b", "a"]);
	});

	it("shows the next tab when the active one is closed", () => {
		for (const id of ["a", "b", "c"]) {
			splits.open(tab(id));
		}

		splits.activate("b");
		splits.closeTab("b");

		expect(splits.focused?.active).toBe("c");
		expect(onClose).toHaveBeenCalledExactlyOnceWith([tab("b")]);
	});

	it("only navigates to panes that share an edge", () => {
		splits.open(tab("top"));
		splits.split("down");
		splits.open(tab("left"));
		splits.split("right");
		splits.open(tab("right"));

		splits.activate("top");

		expect(splits.navigate("right")).toBe(false);
		expect(splits.navigate("down")).toBe(true);
		expect(splits.focused?.active).toBe("left");
	});
});
