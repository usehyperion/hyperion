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

import { plugins } from "./internal";
import {
	onChannel,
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

	// Stored as an object to prevent any value from passing
	let failure: { error: unknown } | undefined;

	// Run the constructor inside the root too so field initializers can create
	// effects. Errors are caught inside so the root is still returned and the
	// effects created before the error can be destroyed.
	const destroy = $effect.root(() => {
		try {
			const instance = new plugin.main(ctx);
			instance.onload();

			// First so it runs last, after what the plugin registered is
			// removed.
			disposers.unshift(() => instance.onunload());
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

function createContext(plugin: InstalledPlugin, disposers: Dispose[]): PluginContext {
	const { id } = plugin.manifest;
	const prefix = `[plugin:${id}]`;

	function track(dispose: Dispose) {
		disposers.push(dispose);
		return dispose;
	}

	const channels: PluginChannels = {
		get: (channelId) => app.channels.get(channelId),
		onJoin(callback) {
			const dispose = track(onChannel("join", callback));

			// Channels joined before the plugin was enabled count too.
			for (const channel of app.channels.values()) {
				if (channel.joined) callback(channel);
			}

			return dispose;
		},
		onLeave: (callback) => track(onChannel("leave", callback)),
		onMessageSent: (callback) => track(onChannel("messageSent", callback)),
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
		decorate: (style) => track(registerUserDecorator(style)),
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
				const dispose = track(registerEmoteProvider(toEmoteProvider(options)));
				const enabled = options.enabled ?? (() => true);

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
						enabled: options.enabled ?? (() => true),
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
						match: (url) => options.match(url),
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
	options: EmoteProviderOptions,
): Parameters<typeof registerEmoteProvider>[0] {
	const { global, channel, userSets } = options;

	return {
		name: options.name,
		icon: options.icon,
		logo: options.logo,
		enabled: options.enabled ?? (() => true),
		global: global && ((_, ctx) => global(loadContext(ctx))),
		channel: channel && ((scope, ctx) => channel(scope, loadContext(ctx))),
		personal: options.personal,
		userSets: userSets && ((user, signal) => userSets(user, { signal })),
		cache:
			options.fresh === false ? false : { fresh: options.fresh ?? DEFAULT_EMOTE_FRESHNESS },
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
