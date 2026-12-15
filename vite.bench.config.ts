import { defineConfig } from "vite-plus";

import base from "./vite.config.ts";

// Pre-bundles Svelte so its internals don't go through module runner getters, which would
// otherwise make up most of what's measured. Run with NODE_ENV=production so that Svelte also
// skips its dev-only checks, as in the app.
export default defineConfig({
	...base,
	test: {
		...base.test,
		projects: undefined,
		deps: {
			optimizer: {
				client: {
					enabled: true,
					include: [
						"svelte",
						"svelte/internal/client",
						"svelte/internal/disclose-version",
						"svelte/internal/flags/legacy",
						"svelte/internal/flags/async",
						"svelte/reactivity",
						"svelte/transition",
						"svelte/motion",
						"svelte/animate",
						"svelte/easing",
						"virtua/svelte",
					],
				},
			},
		},
	},
});
