import type { Dispose, PluginContext } from "@usehyperion/plugin";

import { log } from "#lib/log.js";

import type { InstalledPlugin } from "./internal";

/**
 * Creates the context that a plugin is constructed with. The context adds each
 * cleanup that the plugin registers to `disposers`.
 */
export type ContextFactory = (plugin: InstalledPlugin, disposers: Dispose[]) => PluginContext;

/**
 * Constructs and loads the plugin. Returns the function that disables it, or
 * `undefined` if the plugin failed to load, in which case everything it
 * registered has already been removed.
 */
export function activate(
	plugin: InstalledPlugin,
	createContext: ContextFactory,
): Dispose | undefined {
	const { id } = plugin.manifest;

	const disposers: Dispose[] = [];
	const ctx = createContext(plugin, disposers);

	function dispose() {
		for (const cleanup of disposers.toReversed()) {
			try {
				cleanup();
			} catch (error) {
				log.warn(`Failed to clean up plugin "${id}"`, error);
			}
		}

		disposers.length = 0;
		log.info(`Disabled plugin "${id}"`);
	}

	// Stored as an object to prevent any value from passing
	let failure: { error: unknown } | undefined;

	// Run the constructor inside the root too so field initializers can create
	// effects. Errors are caught inside so the root is still returned and the
	// effects created before the error can be destroyed.
	const destroy = $effect.root(() => {
		try {
			const instance = new plugin.main(ctx);

			// First so it runs last, after what the plugin registered is
			// removed. Added before onload so it also runs when onload throws
			// partway through.
			disposers.unshift(() => instance.onunload());

			instance.onload();
		} catch (error) {
			failure = { error };
		}
	});

	// Registered last so it runs first, before what the plugin registered is
	// removed.
	disposers.push(destroy);

	if (failure) {
		log.error(`Failed to enable plugin "${id}"`, failure.error);
		dispose();

		return undefined;
	}

	log.info(`Enabled plugin "${id}" v${plugin.manifest.version}`);

	return dispose;
}
