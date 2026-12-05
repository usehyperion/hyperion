import type {
	Dispose,
	EmoteData,
	EmoteLoadContext,
	EmoteProviderOptions,
	EmoteScope,
	PluginChannels,
	PluginContext,
	PluginHttp,
	PluginSettings,
	PluginUsers,
	SettingValues,
} from "@usehyperion/plugin";
import { flushSync, untrack } from "svelte";

import type { BaseEmoteManager } from "#lib/managers/base-emote-manager.js";

import { app } from "#lib/app.svelte.js";
import * as cache from "#lib/cache.js";
import { log } from "#lib/log.js";
import { settings } from "#lib/settings.js";
import { fetchJson } from "#lib/util/http.js";
import { MINUTE } from "#lib/util/time.js";

import type { InstalledPlugin } from "./internal";
import type { EmoteSourceContext } from "./registry";

import { activate } from "./activate.svelte";
import { plugins } from "./internal";
import {
	channelEvents,
	registerBadgeProvider,
	registerEmbedProvider,
	registerEmoteProvider,
	registerUserDecorator,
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
 * Enables the plugins that are turned on, enabling and disabling them as their
 * setting changes.
 */
export function startPlugins() {
	if (started) return;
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
		off: (event, listener) => channelEvents.off(event, listener),
		event(channel, component, props, options) {
			app.channels.get(channel.id)?.chat.event(component, props, {
				type: options?.type,
				plugin: id,
			});
		},
		async fetchUser(channel, userId) {
			const known = app.channels.get(channel.id);
			const viewer = await known?.viewers.fetch(userId).catch(() => null);

			return viewer?.user ?? null;
		},
	};

	const users: PluginUsers = {
		get current() {
			return app.user;
		},
		decorate: (style) => track(registerUserDecorator(guard(id, "decorate", style, undefined))),
	};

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
				const enabled = guard(
					id,
					`${options.name} enabled`,
					options.enabled ?? (() => true),
					false,
				);

				const dispose = track(registerEmoteProvider(toEmoteProvider(id, options, enabled)));

				return {
					global: emoteScope(options.name, enabled, () => app.emotes),
					channel(channelId) {
						const channel = app.channels.get(channelId);
						return channel && emoteScope(options.name, enabled, () => channel.emotes);
					},
					dispose,
				};
			},
		},
		badges: {
			provide(options) {
				const { load } = options;

				const dispose = track(
					registerBadgeProvider({
						setId: id,
						name: options.name,
						enabled: guard(
							id,
							`${options.name} enabled`,
							options.enabled ?? (() => true),
							false,
						),
						load: load && ((signal) => load({ signal })),
					}),
				);

				return {
					set: (badge) => void app.badges.setBadge(id, badge),
					give: (userId, version) => app.badges.giveVersion(id, userId, version),
					dispose,
				};
			},
		},
		embeds: {
			provide(options) {
				return track(
					registerEmbedProvider({
						pluginId: id,
						match: guard(id, "embed match", (url: URL) => options.match(url), null),
						component: options.component,
					}),
				);
			},
		},
		register(cleanup) {
			track(cleanup);
		},
	};
}

function toEmoteProvider(
	pluginId: string,
	options: EmoteProviderOptions,
	enabled: () => boolean,
): Parameters<typeof registerEmoteProvider>[0] {
	const { global, channel, personal, userSets } = options;

	return {
		name: options.name,
		icon: options.icon,
		logo: options.logo,
		enabled,
		global: global && ((_, ctx) => global(loadContext(ctx))),
		channel: channel && ((scope, ctx) => channel(scope, loadContext(ctx))),
		personal: personal && guard(pluginId, `${options.name} personal`, personal, undefined),
		userSets: userSets && ((user, signal) => userSets(user, { signal })),
		cache:
			options.fresh === false ? false : { fresh: options.fresh ?? DEFAULT_EMOTE_FRESHNESS },
	};
}

/**
 * Wraps a plugin callback that the app calls synchronously, often while
 * rendering, so that a throw returns the fallback instead of breaking the
 * caller. Only the first error is logged since these can run on every render.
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

function loadContext(ctx: EmoteSourceContext): EmoteLoadContext {
	return {
		signal: ctx.signal,
		force: ctx.force,
		update: (emotes) => ctx.update(emotes),
	};
}

function emoteScope(
	provider: string,
	enabled: () => boolean,
	manager: () => BaseEmoteManager,
): EmoteScope {
	return {
		get loaded() {
			return manager().isLoaded(provider);
		},
		get: (name) => manager().getFrom(provider, name),
		set: (emote: EmoteData) => manager().setFrom(provider, emote),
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
