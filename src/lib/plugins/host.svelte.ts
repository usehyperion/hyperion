import type {
	Dispose,
	PluginContext,
	PluginHttp,
	PluginLogger,
	PluginSettings,
	SettingValues,
} from "@usehyperion/plugin";
import { flushSync, untrack } from "svelte";

import { log } from "#lib/log.js";
import { settings } from "#lib/settings.js";
import { fetchJson } from "#lib/util/http.js";
import { MINUTE } from "#lib/util/time.js";

import type { InstalledPlugin } from "./internal";

import { registerSeventv } from "../providers/seventv";
import { plugins } from "./internal";
import { registerBadgeProvider, registerEmoteProvider } from "./registry";
import { enabledKey, settingKey } from "./settings";

const DEFAULT_EMOTE_FRESHNESS = 5 * MINUTE;

const http: PluginHttp = {
	json: (url, options) => fetchJson(url, options),
};

export function isPluginEnabled(plugin: InstalledPlugin) {
	return settings.state[enabledKey(plugin.manifest.id)] !== false;
}

let started = false;

/**
 * Registers the built-in providers and enables the plugins that are turned on,
 * enabling and disabling them as their setting changes.
 */
export function startPlugins() {
	if (started) return;
	started = true;

	$effect.root(() => {
		// TODO: move to plugin
		registerSeventv();

		for (const plugin of plugins) {
			$effect(() => {
				return isPluginEnabled(plugin) ? untrack(() => activate(plugin)) : undefined;
			});
		}
	});

	// Enable plugins right away so their providers are registered before the
	// first emotes and badges are loaded.
	flushSync();
}

function activate(plugin: InstalledPlugin): Dispose | undefined {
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

	try {
		const destroy = $effect.root(() => plugin.definition.setup(ctx));

		// Registered last so it runs first, before what the plugin registered
		// is removed.
		disposers.push(destroy);
	} catch (error) {
		log.error(`Failed to enable plugin "${id}"`, error);
		dispose();

		return undefined;
	}

	log.info(`Enabled plugin "${id}" v${plugin.manifest.version}`);

	return dispose;
}

function createContext(plugin: InstalledPlugin, disposers: Dispose[]): PluginContext {
	const { id } = plugin.manifest;
	const prefix = `[${id}]`;

	function track(dispose: Dispose) {
		disposers.push(dispose);
		return dispose;
	}

	const logger: PluginLogger = {
		debug: (message) => log.debug(`${prefix} ${message}`),
		info: (message) => log.info(`${prefix} ${message}`),
		warn: (message, cause) => log.warn(`${prefix} ${message}`, cause),
		error: (message, cause) => log.error(`${prefix} ${message}`, cause),
	};

	return {
		id,
		settings: createSettings(plugin),
		log: logger,
		http,
		emotes: {
			provide(options) {
				const { global, channel } = options;

				return track(
					registerEmoteProvider({
						name: options.name,
						icon: options.icon,
						logo: options.logo,
						enabled: options.enabled ?? (() => true),
						global: global && ((_, { signal }) => global({ signal })),
						channel:
							channel &&
							((scope, { signal }) =>
								channel({ id: scope.id, login: scope.user.username }, { signal })),
						cache: {
							fresh: options.fresh ?? DEFAULT_EMOTE_FRESHNESS,
						},
					}),
				);
			},
		},
		badges: {
			provide(options) {
				return track(
					registerBadgeProvider({
						setId: id,
						name: options.name,
						enabled: options.enabled ?? (() => true),
						load: (signal) => options.load({ signal }),
					}),
				);
			},
		},
		onDispose(cleanup) {
			track(cleanup);
		},
	};
}

function createSettings(plugin: InstalledPlugin): SettingValues<PluginSettings> {
	const values = {};

	for (const [key, setting] of Object.entries(plugin.definition.settings ?? {})) {
		const id = settingKey(plugin.manifest.id, key);

		Object.defineProperty(values, key, {
			enumerable: true,
			get: () => settings.state[id] ?? setting.default,
		});
	}

	return values;
}
