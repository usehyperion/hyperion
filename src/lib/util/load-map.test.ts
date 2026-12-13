import { describe, expect, it } from "vite-plus/test";

import type { LoadContext } from "./load-map.ts";
import { LoadMap } from "./load-map.ts";

type Context = LoadContext<string, number>;

interface Load extends PromiseWithResolvers<[string, number][]> {
	context: Context;
}

class TestMap extends LoadMap<string, number> {
	public readonly loads: Load[] = [];

	protected load(context: Context) {
		const load: Load = { ...Promise.withResolvers(), context };
		this.loads.push(load);

		return load.promise;
	}
}

describe("LoadMap", () => {
	it("loads once for concurrent fetches", async () => {
		const map = new TestMap();
		const fetches = Promise.all([map.fetch(), map.fetch()]);

		map.loads[0].resolve([["a", 1]]);
		await fetches;

		expect(map.loads).toHaveLength(1);
		expect([...map]).toEqual([["a", 1]]);
	});

	it("discards a load that finishes after the map was cleared", async () => {
		const map = new TestMap();
		const fetch = map.fetch();

		map.clear();
		map.loads[0].context.update([["stale", 0]]);
		map.loads[0].resolve([["stale", 1]]);
		await fetch;

		expect(map.size).toBe(0);
	});

	it("keeps only the newest load when forced while loading", async () => {
		const map = new TestMap();
		const first = map.fetch();
		const second = map.fetch(true);

		expect(map.loads[1].context.force).toBe(true);

		map.loads[1].resolve([["new", 2]]);
		await second;

		map.loads[0].resolve([["old", 1]]);
		await first;

		expect([...map]).toEqual([["new", 2]]);
	});

	it("loads again after a failed load", async () => {
		const map = new TestMap();
		const failed = map.fetch();

		map.loads[0].reject(new Error("offline"));
		await expect(failed).rejects.toThrow("offline");

		const retry = map.fetch();

		map.loads[1].resolve([["a", 1]]);
		await retry;

		expect([...map]).toEqual([["a", 1]]);
	});
});
