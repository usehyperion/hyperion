import type {
	Dispose,
	EmoteScope,
	PluginChannels,
	PluginContext,
	PluginHttp,
	PluginSettings,
	PluginUsers,
	SettingValues,
} from "@usehyperion/plugin";
import { flushSync, untrack } from "svelte";

import type { EmoteManager } from "#lib/managers/emote-manager.ts";
import { app } from "#lib/app.svelte.ts";
import * as cache from "#lib/cache.ts";
import { log } from "#lib/log.ts";
import { settings } from "#lib/settings.ts";
import { fetchJson } from "#lib/util/http.ts";
import { MINUTE } from "#lib/util/time.ts";

import type { InstalledPlugin } from "./internal";
import { activate } from "./activate.svelte";
import { plugins } from "./internal";
import {
	add,
	badgeProviders,
	channelEvents,
	embedProviders,
	emoteProviders,
	register,
	userDecorators,
} from "./registry";
import { enabledKey, settingKey } from "./settings";
import { pluginUi } from "./ui";

const DEFAULT_EMOTE_FRESHNESS = 5 * MINUTE;

// Only need to create this once since it's stateless
const http: PluginHttp = {
	json: (url, options) => fetchJson(url, options),
};

export function isPluginEnabled(plugin: InstalledPlugin) {
	return settings.state[enabledKey(plugin.manifest.id)] !== false;
}

let started = false;

/**
 * Enables the plugins that are turned on, enabling and disabling them as their setting changes.
 */
export function startPlugins() {
	if (started) {
		return;
	}
	started = true;

	$effect.root(() => {
		for (const plugin of plugins) {
			$effect(() => {
				return isPluginEnabled(plugin)
					? untrack(() => activate(plugin, createContext))
					: undefined;
			});
		}
	});

	// Enable plugins right away so their providers are registered before the
	// first emotes and badges are loaded.
	flushSync();
}

function createContext(plugin: InstalledPlugin, disposers: Dispose[]): PluginContext {
	const { id } = plugin.manifest;
	const prefix = `[plugin:${id}]`;

	function track(dispose: Dispose) {
		disposers.push(dispose);
		return dispose;
	}

	const channels: PluginChannels = {
		get: (channelId) => app.channels.get(channelId),
		on(event, listener) {
			const dispose = track(channelEvents.on(event, listener));

			// Channels joined before the listener was added also count.
			if (event === "join") {
				for (const channel of app.channels.values()) {
					if (channel.joined) {
						channelEvents.emitTo(event, listener, channel);
					}
				}
			}

			return dispose;
		},
		event(channel, component, props, options) {
			app.channels.get(channel.id)?.chat.event(component, props, {
				type: options?.type,
				plugin: id,
			});
		},
		async fetchUser(channel, userId) {
			const known = app.channels.get(channel.id);
			const viewer = await known?.viewers
				.fetch(userId)
				.catch(log.swallow(`Failed to fetch user ${userId}`, "warn"));

			return viewer?.user ?? null;
		},
	};

	const users: PluginUsers = {
		get current() {
			return app.user;
		},
		decorate: (style) => track(add(userDecorators, guard(id, "decorate", style, undefined))),
	};

	function enabled(name: string, callback = () => true) {
		return guard(id, `${name} enabled`, callback, false);
	}

	return {
		id,
		settings: createSettings(plugin),
		log: {
			debug: (message) => log.debug(`${prefix} ${message}`),
			info: (message) => log.info(`${prefix} ${message}`),
			warn: (message, cause) => log.warn(`${prefix} ${message}`, cause),
			error: (message, cause) => log.error(`${prefix} ${message}`, cause),
		},
		http,
		cache: {
			get: (key) => cache.get(`plugin:${id}:${key}`),
			set: (key, value, ttl) => cache.set(`plugin:${id}:${key}`, value, ttl),
		},
		channels,
		users,
		ui: pluginUi,
		emotes: {
			provide(options) {
				const { name, personal } = options;

				if (name === "Twitch") {
					throw new Error(`The emote provider name "${name}" is reserved`);
				}

				const provider = {
					...options,
					enabled: enabled(name, options.enabled),
					personal: personal && guard(id, `${name} personal`, personal, undefined),
					fresh: options.fresh ?? DEFAULT_EMOTE_FRESHNESS,
				};

				return {
					global: emoteScope(name, provider.enabled, () => app.emotes),
					channel(channelId) {
						const channel = app.channels.get(channelId);
						return channel && emoteScope(name, provider.enabled, () => channel.emotes);
					},
					dispose: track(register(emoteProviders, name, provider)),
				};
			},
		},
		badges: {
			provide(options) {
				const provider = {
					...options,
					setId: id,
					enabled: enabled(options.name, options.enabled),
				};

				return {
					set: (badge) => void app.badges.setBadge(id, badge),
					give: (userId, version) => app.badges.giveVersion(id, userId, version),
					revoke: (userId, version) => app.badges.revoke(id, userId, version),
					dispose: track(register(badgeProviders, id, provider)),
				};
			},
		},
		embeds: {
			provide(options) {
				return track(
					add(embedProviders, {
						match: guard(id, "embed match", (url: URL) => options.match(url), null),
						component: options.component,
					}),
				);
			},
		},
		register: track,
	};
}

/**
 * Wraps a plugin callback that the app calls synchronously, often while rendering, so that a throw
 * returns the fallback instead of breaking the caller. Only the first error is logged since these
 * can run on every render.
 */
function guard<A extends unknown[], R, F>(
	id: string,
	name: string,
	callback: (...args: A) => R,
	fallback: F,
): (...args: A) => R | F {
	let logged = false;

	return (...args) => {
		try {
			return callback(...args);
		} catch (error) {
			if (!logged) {
				logged = true;
				log.error(`[plugin:${id}] ${name} failed`, error);
			}

			return fallback;
		}
	};
}

function emoteScope(
	provider: string,
	enabled: () => boolean,
	manager: () => EmoteManager,
): EmoteScope {
	return {
		get loaded() {
			return manager().isLoaded(provider);
		},
		get: (name) => manager().getFrom(provider, name),
		set: (emote) => manager().setFrom(provider, emote),
		delete: (name) => manager().deleteFrom(provider, name),
		async reload(force = false) {
			if (enabled()) {
				await manager().load(provider, force);
			}
		},
		clear: () => manager().clear(provider),
	};
}

function createSettings(plugin: InstalledPlugin): SettingValues<PluginSettings> {
	const values = {};

	for (const [key, setting] of Object.entries(plugin.settings)) {
		const id = settingKey(plugin.manifest.id, key);

		Object.defineProperty(values, key, {
			enumerable: true,
			get: () => settings.state[id] ?? setting.default,
		});
	}

	return values;
}
