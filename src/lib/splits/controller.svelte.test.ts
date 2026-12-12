import type { DockviewApi } from "dockview";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { storage } from "#lib/shell/stores.ts";

import type { StoredLayout } from "./types";
import { SplitController } from "./controller.svelte";
import { LAYOUT_VERSION } from "./types";

vi.mock(import("#lib/log.ts"));

vi.mock(import("#lib/shell/stores.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	storage: { state: { layout: null } } as unknown as typeof storage,
}));

interface FakePanel {
	id: string;
	params?: Record<string, unknown>;
	api: { setActive: () => void; close: () => void };
}

interface FakePanelState {
	params?: Record<string, unknown>;
}

interface FakeLayout {
	panels: Record<string, FakePanelState>;
}

interface FakePanelOptions {
	id: string;
	params?: Record<string, unknown>;
}

/**
 * A single-group workspace with just enough of the API for the controller.
 */
function createApi() {
	let panels: FakePanel[] = [];
	const listeners: (() => void)[] = [];

	const group = {
		id: "group",
		api: { location: { type: "grid" } },
		get panels() {
			return panels;
		},
		get activePanel() {
			return panels.at(-1);
		},
	};

	function changed() {
		for (const listener of listeners) {
			listener();
		}
	}

	function add(id: string, params?: Record<string, unknown>) {
		const panel: FakePanel = {
			id,
			params,
			api: {
				setActive() {},
				close() {
					panels = panels.filter((other) => other !== panel);
					changed();
				},
			},
		};

		panels.push(panel);
	}

	function listen(listener: () => void) {
		listeners.push(listener);
		return { dispose() {} };
	}

	const api = {
		get panels() {
			return panels;
		},
		get groups() {
			return panels.length ? [group] : [];
		},
		get activeGroup() {
			return panels.length ? group : undefined;
		},
		getPanel: (id: string) => panels.find((panel) => panel.id === id),
		addPanel(options: FakePanelOptions) {
			add(options.id, options.params);
			changed();
		},
		fromJSON(data: FakeLayout) {
			panels = [];

			for (const [id, state] of Object.entries(data.panels)) {
				add(id, state.params);
			}
		},
		toJSON: (): FakeLayout => ({
			panels: Object.fromEntries(panels.map((panel) => [panel.id, { params: panel.params }])),
		}),
		clear() {
			panels = [];
		},
		onDidLayoutChange: listen,
		onDidActiveGroupChange: listen,
		onDidActivePanelChange: listen,
	};

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return api as unknown as DockviewApi;
}

function store(panels: Record<string, FakePanelState>) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	storage.state.layout = {
		version: LAYOUT_VERSION,
		workspace: { panels },
	} as unknown as StoredLayout;
}

describe("SplitController", () => {
	beforeEach(() => {
		storage.state.layout = null;
	});

	it("opens channels requested while no workspace is mounted", () => {
		const splits = new SplitController();

		splits.ensure({ id: "a", title: "A" });
		expect(splits.has("a")).toBe(false);

		splits.attach(createApi());
		expect(splits.has("a")).toBe(true);
	});

	it("closes ephemeral tabs on launch but not when the workspace remounts", () => {
		store({ a: {}, b: { params: { ephemeral: true } } });

		const splits = new SplitController();
		splits.attach(createApi());

		expect(splits.has("a")).toBe(true);
		expect(splits.has("b")).toBe(false);

		splits.ensure({ id: "c", title: "C", ephemeral: true });
		splits.detach();
		splits.attach(createApi());

		expect(splits.has("c")).toBe(true);
	});
});
