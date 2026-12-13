// @vitest-environment happy-dom
import type { Window as HappyWindow } from "happy-dom";
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { applyMode, mode } from "./mode.svelte.ts";

const root = document.documentElement;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const { happyDOM } = window as unknown as HappyWindow;

function setSystemDark(dark: boolean) {
	happyDOM.settings.device.prefersColorScheme = dark ? "dark" : "light";
	// happy-dom only re-evaluates media queries on resize.
	window.dispatchEvent(new Event("resize"));
}

// Re-evaluates the module to re-read storage. The copy it returns has its own
// Svelte runtime, so it can't be used with effects created here.
async function load() {
	vi.resetModules();
	return import("./mode.svelte.ts");
}

beforeEach(() => {
	localStorage.clear();
	root.className = "";
	root.style.colorScheme = "";

	setSystemDark(false);
});

describe("mode", () => {
	it("falls back to system for missing or invalid stored values", async () => {
		expect((await load()).mode.preference).toBe("system");

		localStorage.setItem("hyperion:color-scheme", "sepia");
		expect((await load()).mode.preference).toBe("system");

		localStorage.setItem("hyperion:color-scheme", "dark");
		expect((await load()).mode.preference).toBe("dark");
	});

	it("persists the preference", async () => {
		mode.preference = "dark";

		expect(localStorage.getItem("hyperion:color-scheme")).toBe("dark");
		expect((await load()).mode.preference).toBe("dark");
	});
});

describe("applyMode", () => {
	let cleanup: () => void;

	beforeEach(() => {
		mode.preference = "system";

		cleanup = $effect.root(() => {
			$effect(() => applyMode());
		});

		flushSync();
	});

	afterEach(() => cleanup());

	it("follows the OS while the preference is system", () => {
		expect(root.classList.contains("dark")).toBe(false);
		expect(root.style.colorScheme).toBe("light");

		setSystemDark(true);
		flushSync();

		expect(root.classList.contains("dark")).toBe(true);
		expect(root.style.colorScheme).toBe("dark");
	});

	it("ignores the OS once the user picks a mode", () => {
		mode.preference = "light";
		setSystemDark(true);
		flushSync();

		expect(root.classList.contains("dark")).toBe(false);

		mode.preference = "dark";
		setSystemDark(false);
		flushSync();

		expect(root.classList.contains("dark")).toBe(true);
	});

	it("restores transitions after switching", () => {
		mode.preference = "dark";
		flushSync();

		expect(document.head.querySelector("style")).toBeNull();
	});
});
