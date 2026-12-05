import { Plugin, type PluginConstructor, type PluginContext } from "@usehyperion/plugin";
import { flushSync } from "svelte";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { InstalledPlugin } from "./internal";

import { activate, type ContextFactory } from "./activate.svelte";

vi.mock("#lib/log.js", () => ({
	log: {
		info: vi.fn(),
		warn: vi.fn(),
		error: vi.fn(),
	},
}));

let calls: string[] = [];
let seen: number[] = [];

const source = $state({ count: 0 });

beforeEach(() => {
	calls = [];
	seen = [];
});

class Registers extends Plugin {
	public override onunload() {
		calls.push("onunload");
	}

	public onload() {
		this.register(() => calls.push("first"));
		this.register(() => calls.push("second"));
	}
}

class Effects extends Plugin {
	public onload() {
		$effect(() => {
			seen.push(source.count);
		});
	}
}

class FailsInOnload extends Plugin {
	public override onunload() {
		calls.push("onunload");
	}

	public onload() {
		this.register(() => calls.push("cleanup"));

		throw new Error("onload failed");
	}
}

class FailsInConstructor extends Plugin {
	public readonly registered = this.register(() => calls.push("cleanup"));
	public readonly broken = fail();

	public override onunload() {
		calls.push("onunload");
	}

	public onload() {}
}

function fail(): never {
	throw new Error("constructor failed");
}

function install(main: PluginConstructor): InstalledPlugin {
	return {
		manifest: {
			id: "test",
			name: "Test",
			description: "",
			version: "1.0.0",
		},
		settings: {},
		main,
	};
}

// The plugins above only use `register`.
const createContext: ContextFactory = (_, disposers) =>
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	({ register: (cleanup) => void disposers.push(cleanup) }) as PluginContext;

describe("activate", () => {
	it("runs cleanups in reverse order and then onunload when disabled", () => {
		const cleanup = $effect.root(() => {
			const dispose = activate(install(Registers), createContext);
			expect(calls).toEqual([]);

			dispose?.();
			expect(calls).toEqual(["second", "first", "onunload"]);
		});

		cleanup();
	});

	it("stops the plugin's effects when disabled", () => {
		const cleanup = $effect.root(() => {
			const dispose = activate(install(Effects), createContext);
			flushSync();
			expect(seen).toEqual([0]);

			dispose?.();
			source.count++;
			flushSync();
			expect(seen).toEqual([0]);
		});

		cleanup();
	});

	it("removes what was registered and calls onunload when onload throws", () => {
		const cleanup = $effect.root(() => {
			expect(activate(install(FailsInOnload), createContext)).toBeUndefined();
			expect(calls).toEqual(["cleanup", "onunload"]);
		});

		cleanup();
	});

	it("removes what field initializers registered when the constructor throws", () => {
		const cleanup = $effect.root(() => {
			expect(activate(install(FailsInConstructor), createContext)).toBeUndefined();
			expect(calls).toEqual(["cleanup"]);
		});

		cleanup();
	});
});
