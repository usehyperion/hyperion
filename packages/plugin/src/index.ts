/**
 * The Hyperion plugin API.
 *
 * Every export in this module is public, so keep the surface small. Describe
 * data with plain interfaces, not with the app's own classes. The app
 * implements these types, and this module never imports from the app.
 *
 * The only runtime code here is {@linkcode definePlugin}, which returns its
 * argument unchanged. A plugin reaches the app through the
 * {@linkcode PluginContext} that it gets in {@linkcode PluginDefinition.setup}.
 */
import type { Component } from "svelte";

export interface PluginManifest {
	/**
	 * Uses only lowercase letters, digits, and single dashes between them. The
	 * app stores the plugin's settings under this id, so changing it loses the
	 * user's settings.
	 */
	readonly id: string;

	/**
	 * The name shown in the plugin settings.
	 */
	readonly name: string;

	/**
	 * Shown under the switch that enables the plugin. Supports the same
	 * Markdown as {@linkcode PluginSetting} descriptions.
	 */
	readonly description: string;
	readonly version: string;
}

/**
 * The `manifest.json` that the Vite plugin writes next to a built plugin.
 */
export interface BuiltManifest extends PluginManifest {
	/**
	 * The semver range of `@usehyperion/plugin` that the plugin was written
	 * against, taken from the plugin's dependencies.
	 */
	readonly api: string;

	/**
	 * The exact Svelte version that compiled the plugin's components. Compiled
	 * components only work with a matching Svelte runtime.
	 */
	readonly svelte: string;

	/**
	 * The path of the plugin's module, relative to the manifest.
	 */
	readonly entry: string;
}

export interface Emote {
	/**
	 * The {@linkcode EmoteProviderOptions.name} of the provider that supplied
	 * the emote.
	 */
	readonly provider: string;

	/**
	 * The emote's id at its provider.
	 */
	readonly id: string;

	/**
	 * The name the provider gives the emote.
	 */
	readonly name: string;

	/**
	 * A different name the emote has in one channel, if the channel renamed it.
	 */
	alias?: string;

	/**
	 * The name that users see and type. Set it to the alias if there is one,
	 * and to the name if there is not.
	 */
	displayName: string;

	/**
	 * The width of the source image in pixels.
	 */
	readonly width: number;

	/**
	 * The height of the source image in pixels.
	 */
	readonly height: number;

	/**
	 * The width in pixels that the emote takes up in a chat message. It can be
	 * different from the image width.
	 */
	readonly displayWidth: number;

	/**
	 * The height in pixels that the emote takes up in a chat message.
	 */
	readonly displayHeight: number;

	/**
	 * The image candidates for the `srcset` attribute. Each entry has the
	 * format `<url> <density>x`, for example `https://cdn.example/1x 1x`.
	 */
	readonly srcset: string[];

	/**
	 * When true, the emote has no width of its own and the app draws it on top
	 * of the emote before it.
	 */
	readonly zeroWidth?: boolean;
}

export type EmoteData = Omit<Emote, "provider">;

/**
 * The channel fields that the app guarantees to plugins.
 */
export interface PluginChannel {
	/**
	 * The Twitch user id of the channel owner.
	 */
	readonly id: string;

	/**
	 * The lowercase Twitch login name of the channel owner.
	 */
	readonly login: string;
}

export interface LoadContext {
	/**
	 * The app aborts this signal when it no longer needs the result. This
	 * happens when the user disables the provider or when a reload replaces the
	 * load. Pass it to {@linkcode PluginHttp.json} so the request stops too.
	 */
	readonly signal: AbortSignal;
}

/**
 * Registers a source of emotes with {@linkcode PluginContext.emotes}.
 */
export interface EmoteProviderOptions {
	/**
	 * Shown in the emote picker and in emote tooltips. The app uses the name to
	 * identify the provider, so registration throws if another provider already
	 * uses it.
	 */
	readonly name: string;

	/**
	 * The icon for the provider's tab in the emote picker.
	 */
	readonly icon: Component;

	/**
	 * The URL of an image that the emote picker shows as the avatar of the
	 * provider's global emotes.
	 */
	readonly logo: string;

	/**
	 * Returns whether the app loads and shows the provider's emotes. The app
	 * reads it in a reactive context, so the emotes load or disappear when a
	 * value read inside it changes. The provider is always enabled if you omit
	 * it.
	 */
	readonly enabled?: () => boolean;

	/**
	 * Loads the emotes that users can use in every channel.
	 */
	readonly global?: (ctx: LoadContext) => Promise<EmoteData[]>;

	/**
	 * Loads the emotes of one channel. Resolve to an empty array when the
	 * channel has no emotes from this provider. If the provider's API responds
	 * with 404 for such a channel, pass {@linkcode RequestOptions.notFound} to
	 * {@linkcode PluginHttp.json}.
	 */
	readonly channel?: (channel: PluginChannel, ctx: LoadContext) => Promise<EmoteData[]>;

	/**
	 * How many seconds the app uses cached emotes before it fetches them again.
	 * The default is 5 minutes.
	 */
	readonly fresh?: number;
}

export interface BadgeData {
	/**
	 * Identifies the badge among this provider's badges. The keys of
	 * {@linkcode BadgeSet.users} refer to this value.
	 */
	readonly version: string;

	readonly title: string;

	/**
	 * The alt text of the badge image. The default is the title.
	 */
	readonly description?: string;

	/**
	 * A CSS background color for the badge.
	 */
	readonly color?: string;

	readonly imageUrl: string;
}

/**
 * A provider's badges and the users who have them.
 */
export interface BadgeSet {
	readonly badges: BadgeData[];

	/**
	 * The Twitch user ids that have each badge, keyed by
	 * {@linkcode BadgeData.version}. The app ignores versions that are not in
	 * {@linkcode badges}.
	 */
	readonly users: Record<string, string[]>;
}

/**
 * Registers a source of badges with {@linkcode PluginContext.badges}.
 */
export interface BadgeProviderOptions {
	/**
	 * A readable name for the provider. The app identifies the badges by the
	 * plugin id, not by this name.
	 */
	readonly name: string;

	/**
	 * Returns whether the app loads and shows the provider's badges. The app
	 * reads it in a reactive context, so the badges load or disappear when a
	 * value read inside it changes. The provider is always enabled if you omit
	 * it.
	 */
	readonly enabled?: () => boolean;

	/**
	 * Loads all of the provider's badges and the users who have them.
	 */
	readonly load: (ctx: LoadContext) => Promise<BadgeSet>;
}

interface SettingBase {
	readonly label: string;

	/**
	 * Shown under the label. Supports inline code, links, bold, and italics.
	 */
	readonly description?: string;

	/**
	 * More words that match this setting in the settings search. The search
	 * already matches the label and description.
	 */
	readonly keywords?: string[];
}

interface ChoiceItem {
	readonly label: string;

	/**
	 * The value that the setting stores when the user selects this item.
	 */
	readonly value: string;
	readonly description?: string;
}

/**
 * One user-facing setting. The `type` selects the control that the settings
 * page shows, and `default` sets the value type that
 * {@linkcode PluginContext.settings} returns for it.
 */
export type PluginSetting = SettingBase &
	(
		| {
				readonly type: "switch";
				readonly default: boolean;
		  }
		| {
				readonly type: "input";
				readonly default: string;
				readonly placeholder?: string;
		  }
		| {
				/**
				 * `radio` shows every item at once. `select` shows the items in a
				 * dropdown, which suits longer lists.
				 */
				readonly type: "radio" | "select";

				/**
				 * The {@linkcode ChoiceItem.value} of the item selected by default.
				 */
				readonly default: string;
				readonly items: ChoiceItem[];
		  }
		| {
				readonly type: "slider";
				readonly default: number;
				readonly min?: number;
				readonly max?: number;
				readonly step?: number;

				/**
				 * Shows a tick mark at each step along the track.
				 */
				readonly showSteps?: boolean;

				/**
				 * Formats the value that the slider displays, for example to add a
				 * unit.
				 */
				readonly formatValue?: (value: number) => string;
		  }
	);

/**
 * A plugin's settings, keyed by a name that is unique in the plugin. The app
 * stores each value as `plugins.<plugin id>.<key>`, so renaming a key resets
 * that setting for every user. The key `enabled` is reserved for the switch
 * that turns the plugin on and off.
 */
export type PluginSettings = Record<string, PluginSetting>;

type SettingValue<T extends PluginSetting> = T["default"] extends boolean
	? boolean
	: T["default"] extends number
		? number
		: string;

/**
 * The current value of each of the plugin's settings, or its default if the
 * user has not changed it. When you read a value in a reactive context, the
 * context runs again after the user changes that setting.
 */
export type SettingValues<S extends PluginSettings> = {
	readonly [K in keyof S]: SettingValue<S[K]>;
};

export interface RequestOptions<T> {
	/**
	 * @default "GET"
	 */
	readonly method?: "GET" | "POST";
	readonly headers?: HeadersInit;

	/**
	 * Sent as a JSON request body.
	 */
	readonly body?: Record<string, unknown>;

	/**
	 * Cancels the request. When this signal aborts, the promise rejects with
	 * the signal's reason, not with a timeout error.
	 */
	readonly signal?: AbortSignal;

	/**
	 * The value to resolve with when the server responds with 404. Without it,
	 * a 404 rejects like any other error status.
	 */
	readonly notFound?: T;
}

export interface PluginHttp {
	/**
	 * Fetches a URL and parses the response as JSON. The request uses the
	 * app's timeout, and an error status or timeout rejects with the app's API
	 * error, so failures look the same as the app's own requests.
	 */
	json<T>(url: string, options?: RequestOptions<T>): Promise<T>;
}

/**
 * Writes to the app's log. Each message starts with the plugin id in
 * brackets, so you do not need to add it.
 */
export interface PluginLogger {
	debug(message: string): void;
	info(message: string): void;
	warn(message: string, cause?: unknown): void;
	error(message: string, cause?: unknown): void;
}

/**
 * Registers providers of one kind. Each call registers one provider and
 * returns a function that removes it.
 */
interface Provider<T> {
	provide(options: T): Dispose;
}

/**
 * Removes what a call registered.
 *
 * This only has an effect during the plugin's lifetime since the app removes
 * everything that the plugin registered when it's disabled.
 */
export type Dispose = () => void;

/**
 * The plugin's access to the app. The app creates a new context each time
 * the plugin is enabled.
 */
export interface PluginContext<S extends PluginSettings = PluginSettings> {
	/**
	 * The plugin's {@linkcode PluginManifest.id}.
	 */
	readonly id: string;
	readonly settings: SettingValues<S>;
	readonly log: PluginLogger;
	readonly http: PluginHttp;

	/**
	 * Registers emote providers. A plugin can register more than one, but each
	 * one needs a unique name.
	 */
	readonly emotes: Provider<EmoteProviderOptions>;

	/**
	 * Registers the plugin's badge provider. The app stores badges under the
	 * plugin id, so a plugin can register only one badge provider at a time.
	 * Attempting to register more than one will throw an error.
	 */
	readonly badges: Provider<BadgeProviderOptions>;

	/**
	 * Adds a function that runs when the plugin is disabled. Cleanup functions
	 * run in the reverse order of registration. If one throws, the app logs
	 * the error and continues with the next.
	 */
	onDispose(cleanup: Dispose): void;
}

/**
 * The behavior of a plugin. Its name and other details are in its
 * {@linkcode PluginManifest}.
 */
export interface PluginDefinition<S extends PluginSettings = PluginSettings> {
	/**
	 * The settings shown for the plugin on the settings page.
	 */
	readonly settings?: S;

	/**
	 * Runs inside an [`$effect.root`](https://svelte.dev/docs/svelte/$effect#$effect.root)
	 * each time the plugin is enabled. Effects created here stop when the
	 * plugin is disabled. The returned function runs before the app removes
	 * what the plugin registered. If `setup` throws, the app logs the error and
	 * removes everything that it registered before it threw.
	 */
	setup(ctx: PluginContext<S>): Dispose | void;
}

export function definePlugin<const S extends PluginSettings = PluginSettings>(
	definition: PluginDefinition<S>,
): PluginDefinition {
	return definition;
}
