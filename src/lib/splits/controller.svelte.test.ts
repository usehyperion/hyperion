import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { storage } from "#lib/shell/stores.js";

import { SplitController } from "./controller.svelte";
import { isPlaceholder, restoreLayout } from "./layout";
import { LAYOUT_VERSION } from "./types";

vi.mock(import("#lib/shell/stores.js"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	storage: {
		state: { layout: null },
	} as unknown as typeof import("#lib/shell/stores.js").storage,
}));

beforeEach(() => {
	storage.state.layout = null;
});

const channel = (id: string, ephemeral?: boolean) => ({ id, title: id, ephemeral });

describe("SplitController", () => {
	test("opening a channel replaces the placeholder of the focused group", () => {
		const splits = new SplitController();

		splits.ensure(channel("a"));
		splits.split(splits.focused?.id, "right");

		const placeholder = splits.focused;
		expect(placeholder?.tabs.every(isPlaceholder)).toBe(true);

		splits.ensure(channel("b"));

		expect(splits.focused?.id).toBe(placeholder?.id);
		expect(splits.focused?.tabs).toEqual(["b"]);
		expect(Object.keys(splits.layout.tabs).some(isPlaceholder)).toBe(false);
	});

	test("opening an open channel activates it instead of adding it again", () => {
		const splits = new SplitController();

		splits.ensure(channel("a"));
		splits.ensure(channel("b"));
		splits.splitWithTab(splits.focused?.id, "down", channel("c"));
		splits.ensure(channel("a"));

		expect(splits.focused?.tabs).toEqual(["a", "b"]);
		expect(splits.focused?.active).toBe("a");
	});

	test("closing a group's only channel removes the group", () => {
		const splits = new SplitController();

		splits.ensure(channel("a"));
		splits.splitWithTab(splits.focused?.id, "right", channel("b"));
		splits.closeTab("b");

		expect(splits.layout.root).toMatchObject({ type: "stack", tabs: ["a"] });
	});
});

describe("restoreLayout", () => {
	test("drops ephemeral tabs and the groups they leave empty", () => {
		const splits = new SplitController();

		splits.ensure(channel("a"));
		splits.splitWithTab(splits.focused?.id, "right", channel("b", true));

		const restored = restoreLayout({ version: LAYOUT_VERSION, workspace: splits.layout });

		expect(Object.keys(restored?.workspace.tabs ?? {})).toEqual(["a"]);
		expect(restored?.workspace.root).toMatchObject({ type: "stack", tabs: ["a"] });
	});

	test("discards layouts from other versions", () => {
		const splits = new SplitController();
		splits.ensure(channel("a"));

		expect(restoreLayout({ version: LAYOUT_VERSION - 1, workspace: splits.layout })).toBeNull();
	});
});
