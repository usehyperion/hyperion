import type { Channel, Emote, User } from "@usehyperion/types";
import type { Component, ComponentProps, Snippet } from "svelte";

export type { Channel, Emote, User } from "@usehyperion/types";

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

export type EmoteData = Omit<Emote, "provider">;

/**
 * Emotes that the current user can use in every channel, such as a
 * subscription to the provider. Shown as one group in the emote picker.
 */
export interface EmoteSetData {
	/**
	 * Unique among the sets of every provider.
	 */
	readonly id: string;
	readonly name: string;
	readonly emotes: EmoteData[];
}

export interface ChannelEventOptions {
	/**
	 * Set as the event's `data-type` attribute so themes can style it. The
	 * plugin id is set as `data-plugin`, so types only need to be unique
	 * within the plugin.
	 */
	readonly type?: string;
}

export interface LoadContext {
	/**
	 * The app aborts this signal when it no longer needs the result. This
	 * happens when the user disables the provider or when a reload replaces the
	 * load. Pass it to {@linkcode PluginHttp.json} so the request stops too.
	 */
	readonly signal: AbortSignal;
}

export interface EmoteLoadContext extends LoadContext {
	/**
	 * Whether the user asked for a reload, so cached emotes shouldn't be used.
	 * Only relevant when the provider caches emotes itself, see
	 * {@linkcode EmoteProviderOptions.fresh}.
	 */
	readonly force: boolean;

	/**
	 * Replaces the emotes that the load resolved with, for example after a
	 * provider that caches emotes itself finds that they changed. Returns
	 * whether the emotes were applied, which they aren't once
	 * {@linkcode signal} has aborted.
	 */
	update(emotes: EmoteData[]): boolean;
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
	readonly global?: (ctx: EmoteLoadContext) => Promise<EmoteData[]>;

	/**
	 * Loads the emotes of one channel. Resolve to an empty array when the
	 * channel has no emotes from this provider. If the provider's API responds
	 * with 404 for such a channel, pass {@linkcode RequestOptions.notFound} to
	 * {@linkcode PluginHttp.json}.
	 */
	readonly channel?: (channel: Channel, ctx: EmoteLoadContext) => Promise<EmoteData[]>;

	/**
	 * Finds an emote that only the given user can use, in any channel, by the
	 * name it's typed as. The app calls it for every word of the user's
	 * messages and prefers its result over other emotes, so it must be
	 * synchronous and cheap.
	 */
	readonly personal?: (userId: string, name: string) => EmoteData | undefined;

	/**
	 * Loads the sets of emotes that the current user can use in every
	 * channel, for the emote picker and autocompletion.
	 */
	readonly userSets?: (user: User, ctx: LoadContext) => Promise<EmoteSetData[]>;

	/**
	 * How many seconds the app uses cached emotes before it fetches them again.
	 * The default is 5 minutes. Pass `false` to cache emotes yourself with
	 * {@linkcode PluginContext.cache}, for example to check whether they
	 * changed rather than refetching them after a fixed time.
	 */
	readonly fresh?: number | false;
}

/**
 * A provider's emotes in one place, either globally or in one channel.
 */
export interface EmoteScope {
	/**
	 * Whether the provider's emotes have loaded here.
	 */
	readonly loaded: boolean;

	/**
	 * Finds one of the provider's emotes by the name it's typed as.
	 */
	get(name: string): Emote | undefined;

	/**
	 * Adds an emote or replaces the one with the same
	 * {@linkcode Emote.displayName}, for example after a live update.
	 */
	set(emote: EmoteData): void;

	/**
	 * Removes one of the provider's emotes by the name it's typed as.
	 */
	delete(name: string): void;

	/**
	 * Loads the provider's emotes again if it's enabled. With `force`, the
	 * load skips the cache.
	 */
	reload(force?: boolean): Promise<void>;

	/**
	 * Removes the provider's emotes until they're loaded again.
	 */
	clear(): void;
}

export interface EmoteProviderHandle {
	readonly global: EmoteScope;

	/**
	 * The provider's emotes in a channel, or `undefined` if the app doesn't
	 * know the channel.
	 */
	channel(id: string): EmoteScope | undefined;
	readonly dispose: Dispose;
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
	 * Loads all of the provider's badges and the users who have them. Omit it
	 * if the badges arrive some other way, and add them with
	 * {@linkcode BadgeProviderHandle}.
	 */
	readonly load?: (ctx: LoadContext) => Promise<BadgeSet>;
}

export interface BadgeProviderHandle {
	/**
	 * Adds a badge or replaces the one with the same version.
	 */
	set(badge: BadgeData): void;

	/**
	 * Gives a badge that was added with {@linkcode set} or loaded to a user.
	 * Does nothing if the provider has no badge with that version.
	 */
	give(userId: string, version: string): void;
	readonly dispose: Dispose;
}

export interface EmbedCardProps {
	/**
	 * Where clicking the card leads.
	 */
	readonly href: string;

	/**
	 * The accessible name of the card's link.
	 */
	readonly label: string;

	/**
	 * Set as the card's `data-type` attribute so themes can style it.
	 */
	readonly type: string;

	/**
	 * The square area at the start of the card, usually an image.
	 */
	readonly media: Snippet;

	/**
	 * The text next to the media.
	 */
	readonly children: Snippet;
}

/**
 * Components from the app for plugins to render, so plugin UI looks like the
 * rest of the app.
 */
export interface PluginUi {
	/**
	 * A user's name in their color and decorations.
	 */
	readonly Username: Component<{ user: User }>;

	/**
	 * An emote at its chat size, with its tooltip.
	 */
	readonly Emote: Component<{ emote: Emote }>;

	/**
	 * The card that link embeds use.
	 */
	readonly EmbedCard: Component<EmbedCardProps>;
}

export interface EmbedProps<T> {
	readonly url: URL;

	/**
	 * What {@linkcode EmbedProviderOptions.match} returned for the URL.
	 */
	readonly data: T;
	readonly ui: PluginUi;
}

/**
 * Registers a kind of link embed with {@linkcode PluginContext.embeds}.
 */
export interface EmbedProviderOptions<T> {
	/**
	 * Returns what the component needs to embed the URL, or `null` if the
	 * provider doesn't embed it. The app calls it for every link in chat, so
	 * it must be synchronous and cheap.
	 */
	match(url: URL): T | null;

	/**
	 * Renders the embed. It can load more data itself.
	 */
	readonly component: Component<EmbedProps<T>>;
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
 * Stores data across launches in the app's cache. Keys are scoped to the
 * plugin, and the user can clear the cache at any time.
 */
export interface PluginCache {
	get<T>(key: string): Promise<T | null>;

	/**
	 * @param ttl Seconds until the entry is removed. The default is 30 days.
	 */
	set(key: string, value: unknown, ttl?: number): Promise<void>;
}

export interface PluginChannels {
	/**
	 * A channel that the app knows, or `undefined`.
	 */
	get(id: string): Channel | undefined;

	/**
	 * Runs whenever the current user joins a channel's chat, including after a
	 * reconnect.
	 */
	onJoin(callback: (channel: Channel) => void): Dispose;

	/**
	 * Runs when the current user leaves a channel's chat.
	 */
	onLeave(callback: (channel: Channel) => void): Dispose;

	/**
	 * Runs after the current user sent a message in a channel.
	 */
	onMessageSent(callback: (channel: Channel) => void): Dispose;

	/**
	 * Adds an event to the channel's chat, rendered by the given component
	 * with the event chrome around it. Does nothing if the app no longer knows
	 * the channel.
	 */
	event<C extends Component<any>>(
		channel: Channel,
		component: C,
		props: ComponentProps<C>,
		options?: ChannelEventOptions,
	): void;

	/**
	 * Resolves a user as a viewer of the channel, fetching them if the app
	 * hasn't seen them yet. Resolves to `null` if the user doesn't exist or
	 * the app no longer knows the channel.
	 */
	fetchUser(channel: Channel, userId: string): Promise<User | null>;
}

export interface PluginUsers {
	/**
	 * The signed in user, or `null` while nobody is signed in. Reactive.
	 */
	readonly current: User | null;

	/**
	 * Adds CSS that styles a user's name, for example a gradient. The app
	 * reads it in a reactive context and uses the first decoration that
	 * returns a value, after the user's color.
	 */
	decorate(style: (userId: string) => string | undefined): Dispose;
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
 * returns a way to remove it.
 */
interface Provider<T, R = Dispose> {
	provide(options: T): R;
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
	readonly cache: PluginCache;
	readonly channels: PluginChannels;
	readonly users: PluginUsers;
	readonly ui: PluginUi;

	/**
	 * Registers emote providers. A plugin can register more than one, but each
	 * one needs a unique name.
	 */
	readonly emotes: Provider<EmoteProviderOptions, EmoteProviderHandle>;

	/**
	 * Registers the plugin's badge provider. The app stores badges under the
	 * plugin id, so a plugin can register only one badge provider at a time.
	 * Attempting to register more than one will throw an error.
	 */
	readonly badges: Provider<BadgeProviderOptions, BadgeProviderHandle>;

	/**
	 * Registers link embeds. The first provider that matches a link embeds it.
	 */
	readonly embeds: {
		provide<T>(options: EmbedProviderOptions<T>): Dispose;
	};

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
