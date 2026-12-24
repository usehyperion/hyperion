// @vitest-environment happy-dom
import { invoke } from "@tauri-apps/api/core";
import { flushSync } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Store } from "./store.svelte.ts";

vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("#lib/log.ts"));

interface State {
	[key: string]: unknown;
	volume: number;
	tabs: { id: string }[];
}

let store: Store<State>;

function mockSaved(saved: Partial<State>) {
	vi.mocked(invoke).mockImplementation(async (command) =>
		command === "load_store" ? saved : undefined,
	);
}

function lastSaved() {
	flushSync();
	return vi.mocked(invoke).mock.lastCall;
}

beforeEach(() => {
	vi.mocked(invoke).mockReset();
	store = new Store<State>("storage", { volume: 1, tabs: [] });
});

describe("Store", () => {
	it("keeps defaults for keys that weren't saved", async () => {
		mockSaved({ tabs: [{ id: "a" }] });
		await store.start();

		expect(store.state).toEqual({ volume: 1, tabs: [{ id: "a" }] });
	});

	it("saves nested changes and new keys along with unknown ones", async () => {
		mockSaved({ tabs: [{ id: "a" }], legacy: true });
		await store.start();
		flushSync();

		store.state.tabs[0].id = "b";

		expect(lastSaved()).toEqual([
			"save_store",
			{ id: "storage", state: { volume: 1, tabs: [{ id: "b" }], legacy: true } },
		]);

		store.state.added = "new";

		expect(lastSaved()).toEqual([
			"save_store",
			{
				id: "storage",
				state: { volume: 1, tabs: [{ id: "b" }], legacy: true, added: "new" },
			},
		]);
	});

	it("doesn't overwrite the file after failing to load it", async () => {
		vi.mocked(invoke).mockRejectedValue(new Error("Permission denied"));
		await expect(store.start()).rejects.toThrow("Permission denied");

		store.state.volume = 0;
		flushSync();

		expect(invoke).not.toHaveBeenCalledWith("save_store", expect.anything());
	});
});
