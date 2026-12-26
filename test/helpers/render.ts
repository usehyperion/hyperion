import type { Component } from "svelte";
import { flushSync, mount, unmount } from "svelte";
import { vi } from "vite-plus/test";

import Popout from "#lib/components/Popout.svelte";

/**
 * Mounts a component into the document with the context the root layout would give it.
 */
export function render<Props extends Record<string, unknown>>(
	component: Component<Props>,
	props: Props,
) {
	const target = document.createElement("div");
	document.body.append(target);

	const instance = mount(Popout<Props>, { target, props: { component, props } });

	async function dispose() {
		await unmount(instance);
		target.remove();
	}

	return { target, unmount: dispose };
}

/**
 * Lets pending effects, resize observers, and timers run.
 */
export async function settle() {
	for (let i = 0; i < 5; i++) {
		flushSync();
		// oxlint-disable-next-line no-await-in-loop - each round reacts to the previous one
		await vi.advanceTimersByTimeAsync(0);
	}

	flushSync();
}
