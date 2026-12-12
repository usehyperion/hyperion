import type { Component } from "svelte";
import { mount, unmount } from "svelte";

/**
 * A part of the workspace rendered by a Svelte component.
 */
export interface SvelteRenderer<T> {
	readonly element: HTMLElement;
	init: (params: T) => void;
	dispose: () => void;
}

/**
 * Renders a Svelte component as a part of the workspace. The host's context is passed on since a
 * mounted component starts without one.
 */
export function render<T, P extends Record<string, any>>(
	component: Component<P>,
	context: Map<unknown, unknown>,
	props: (params: T) => P,
	className: string,
): SvelteRenderer<T> {
	const element = document.createElement("div");
	element.className = className;

	let instance: ReturnType<typeof mount> | undefined;

	return {
		element,
		init(params) {
			instance = mount(component, {
				target: element,
				props: props(params),
				context,
			});
		},
		dispose() {
			if (instance) {
				void unmount(instance);
			}
		},
	};
}
