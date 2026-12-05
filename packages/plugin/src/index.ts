import type { Channel, Emote, User } from "@usehyperion/types";
import type { Component, ComponentProps, Snippet } from "svelte";

export type { Channel, Emote, User } from "@usehyperion/types";

export interface PluginManifest {
	/**
	 * Uses only lowercase letters, digits, and dashes. The app stores the
	 * plugin's settings under this id, so changing it will reset the user's
	 * settings.
	 */
	readonly id: string;

	/**
	 * The name shown in the plugin settings.
	 */
	readonly name: string;

	/**
	 * The description shown in the plugin settings. Supports the same markdown
	 * as {@linkcode PluginSetting} descriptions.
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
 * Emotes that the current user can use in every channel, for example from a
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
	 * Set as the event's `data-type` attribute. The plugin id is set as
	 * `data-plugin`, so types only need to be unique within the plugin.
	 */
	readonly type?: string;
}

export interface LoadContext {
	/**
	 * The app aborts this signal when it no longer needs the result. This
	 * happens when the user disables the provider or when a reload replaces the
	 * load. Pass it to {@linkcode PluginHttp.json} to also stop the request.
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
	 * whether the emotes were applied. If the {@linkcode signal} was aborted,
	 * then this is `false`.
	 */
	update(emotes: EmoteData[]): boolean;
}

/**
 * Registers a source of emotes with {@linkcode Plugin.emotes}.
 */
export interface EmoteProviderOptions {
	/**
	 * Shown in the emote picker and in emote tooltips. The app uses the name to
	 * identify the provider, so registration throws if another provider already
	 * uses the same name.
	 */
	readonly name: string;

	/**
	 * The icon for the provider's tab in the emote picker.
	 */
	readonly icon: Component;

	/**
	 * The image URL that the emote picker shows as the avatar of the
	 * provider's global emotes.
	 */
	readonly logo: string;

	/**
	 * Returns whether the app loads and shows the provider's emotes. The app
	 * reads it in a reactive context, so the emotes load or disappear when a
	 * value read inside it changes. The provider is always enabled by default.
	 * If it throws, the app logs the error and treats the provider as disabled.
	 */
	readonly enabled?: () => boolean;

	/**
	 * Loads the emotes that users can use in every channel.
	 */
	readonly global?: (ctx: EmoteLoadContext) => Promise<EmoteData[]>;

	/**
	 * Loads the emotes of a channel. Resolve to an empty array when the channel
	 * has no emotes from this provider. If the provider's API responds with 404
	 * for such a channel, pass {@linkcode RequestOptions.notFound} to
	 * {@linkcode PluginHttp.json}.
	 */
	readonly channel?: (channel: Channel, ctx: EmoteLoadContext) => Promise<EmoteData[]>;

	/**
	 * Finds an emote that only the given user can use, in any channel, by its
	 * name. Personal emotes are prioritized over global and channel emotes.
	 */
	readonly personal?: (userId: string, name: string) => EmoteData | undefined;

	/**
	 * Loads the sets of emotes that the current user can use in every
	 * channel, for the emote picker and autocompletion.
	 */
	readonly userSets?: (user: User, ctx: LoadContext) => Promise<EmoteSetData[]>;

	/**
	 * How many seconds the app uses cached emotes before it fetches them again.
	 * Pass `false` to cache emotes yourself with {@linkcode Plugin.cache}, for
	 * example to check whether they changed rather than refetching them after
	 * a fixed time.
	 *
	 * @default 300 // 5 minutes
	 */
	readonly fresh?: number | false;
}

/**
 * The scope of which a provider's emotes are available, either globally or in
 * a channel.
 */
export interface EmoteScope {
	/**
	 * Whether the provider's emotes have loaded here.
	 */
	readonly loaded: boolean;

	/**
	 * Finds one of the provider's emotes by its name.
	 */
	get(name: string): Emote | undefined;

	/**
	 * Adds an emote or replaces the one with the same
	 * {@linkcode Emote.displayName}, for example after a live update.
	 */
	set(emote: EmoteData): void;

	/**
	 * Removes one of the provider's emotes by its name.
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
	readonly dispose: Dispose;

	/**
	 * The provider's emotes in a channel, or `undefined` if the app doesn't
	 * know the channel.
	 */
	channel(id: string): EmoteScope | undefined;
}

export interface BadgeData {
	/**
	 * Identifies the badge among this provider's badges. The keys of
	 * {@linkcode BadgeSet.users} refer to this value.
	 */
	readonly version: string;
	readonly title: string;

	/**
	 * The alt text of the badge image; defaults to the title.
	 */
	readonly description?: string;

	/**
	 * A CSS background color for the badge.
	 */
	readonly color?: string;
	readonly imageUrl: string;
}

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
 * Registers a source of badges with {@linkcode Plugin.badges}.
 */
export interface BadgeProviderOptions {
	/**
	 * A readable name for the provider.
	 */
	readonly name: string;

	/**
	 * Returns whether the app loads and shows the provider's badges. The app
	 * reads it in a reactive context, so the badges load or disappear when a
	 * value read inside it changes. The provider is always enabled by default.
	 * If it throws, the app logs the error and treats the provider as disabled.
	 */
	readonly enabled?: () => boolean;

	/**
	 * Loads all of the provider's badges and their users. Omit it if the badges
	 * arrive some other way, and add them with {@linkcode BadgeProviderHandle}.
	 */
	readonly load?: (ctx: LoadContext) => Promise<BadgeSet>;
}

export interface BadgeProviderHandle {
	/**
	 * Adds a badge or replaces the one with the same version.
	 */
	set(badge: BadgeData): void;

	/**
	 * Gives a user a badge that {@linkcode BadgeProviderOptions.load} returned
	 * or that was added with {@linkcode set}. Does nothing if the provider has
	 * no badge with that version.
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
	 * Set as the card's `data-type` attribute.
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
 * Components from the app that plugins can render.
 */
export interface PluginUi {
	/**
	 * A user's name in their color and decorations.
	 */
	readonly Username: Component<{ user: User }>;

	/**
	 * An emote at its chat size with a tooltip.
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
 * Registers a kind of link embed with {@linkcode Plugin.embeds}.
 */
export interface EmbedProviderOptions<T> {
	/**
	 * Returns the data the component needs to embed the URL, or `null` if the
	 * provider doesn't embed anything. This is called for every link in chat.
	 * If it throws, the app logs the error and treats it as `null`.
	 */
	match(url: URL): T | null;

	/**
	 * Renders the embed. This is where you can load more data if necessary.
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
	 * Additional search terms that aren't included in the label or description.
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
				 * - `radio` shows every item at once.
				 * - `select` shows the items in a dropdown, suited for longer lists.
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
 * A plugin's settings, keyed by a name that is unique in the plugin. Each value
 * is stored as `plugins.<plugin id>.<key>`, so renaming a key will reset the
 * value. The key `enabled` is reserved for the plugin itself.
 */
export type PluginSettings = Record<string, PluginSetting>;

// Distributes over the union so the values of the base `PluginSettings` widen
// to every value type rather than narrowing to `string`.
type SettingValue<T extends PluginSetting> = T extends { readonly default: infer D }
	? D extends boolean
		? boolean
		: D extends number
			? number
			: string
	: never;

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
	 * the signal's reason.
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
	 * @param ttl Seconds until the entry is removed; defaults to 30 days.
	 */
	set(key: string, value: unknown, ttl?: number): Promise<void>;
}

/**
 * Maps each event name to the arguments its listeners receive.
 */
export type EventMap<E> = { [K in keyof E]: unknown[] };

export type Listener<A extends unknown[]> = (...args: A) => void;

/**
 * Notifies listeners of named events. Listeners are removed when the plugin
 * is disabled, so removing them yourself is only needed before that.
 */
export interface EventEmitter<E extends EventMap<E>> {
	/**
	 * Adds a listener for the event. If it throws, the app logs the error and
	 * continues with the next listener.
	 */
	on<K extends keyof E>(event: K, listener: Listener<E[K]>): Dispose;

	/**
	 * Removes a listener added with {@linkcode on}. This does the same as
	 * calling the function returned by `on`.
	 */
	off<K extends keyof E>(event: K, listener: Listener<E[K]>): void;
}

export interface ChannelEvents {
	/**
	 * The current user joined a channel's chat, including after a reconnect.
	 * A listener added while channels are already joined runs for each of
	 * them right away.
	 */
	join: [channel: Channel];

	/**
	 * The current user left a channel's chat.
	 */
	leave: [channel: Channel];

	/**
	 * The current user sent a message in a channel.
	 */
	messageSent: [channel: Channel];
}

export interface PluginChannels extends EventEmitter<ChannelEvents> {
	/**
	 * A channel that the app has in memory, or `undefined`.
	 */
	get(id: string): Channel | undefined;

	/**
	 * Adds an event to the channel's chat, rendered by the given component
	 * with the event chrome around it. Does nothing if the app no longer has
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
	 * the app no longer has the channel.
	 */
	fetchUser(channel: Channel, userId: string): Promise<User | null>;
}

export interface PluginUsers {
	/**
	 * The signed-in user, or `null` while nobody is signed in. Reactive.
	 */
	readonly current: User | null;

	/**
	 * Adds CSS that styles a user's name, for example a gradient. The app
	 * reads it in a reactive context and uses the first decoration that
	 * returns a value, after the user's color. If it throws, the app logs the
	 * error and moves on to the next decoration.
	 */
	decorate(style: (userId: string) => string | undefined): Dispose;
}

/**
 * Writes to the app's log. Each message from a plugin is prefixed with
 * `[plugin:<id>]`.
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

interface EmbedProvider {
	provide<T>(options: EmbedProviderOptions<T>): Dispose;
}

/**
 * Removes what a call registered.
 *
 * This only has an effect during the plugin's lifetime since the app removes
 * everything that the plugin registered when it's disabled.
 */
export type Dispose = () => void;

export interface PluginContext<S extends PluginSettings = PluginSettings> {
	readonly id: string;
	readonly settings: SettingValues<S>;
	readonly log: PluginLogger;
	readonly http: PluginHttp;
	readonly cache: PluginCache;
	readonly channels: PluginChannels;
	readonly users: PluginUsers;
	readonly ui: PluginUi;
	readonly emotes: Provider<EmoteProviderOptions, EmoteProviderHandle>;
	readonly badges: Provider<BadgeProviderOptions, BadgeProviderHandle>;
	readonly embeds: EmbedProvider;
	register(cleanup: Dispose): void;
}

/**
 * The base class of every plugin.
 *
 * The app's services are available as fields from the constructor on, so
 * field initializers can use them. Everything the plugin registers through
 * them is removed when the plugin is disabled.
 *
 * If you need to provide settings for your plugin, extend
 * {@linkcode Plugin.withSettings} instead.
 */
export abstract class Plugin<
	S extends PluginSettings = PluginSettings,
> implements PluginContext<S> {
	/**
	 * The settings shown for the plugin on the settings page, set by
	 * {@linkcode Plugin.withSettings}.
	 */
	public static readonly settings?: PluginSettings;

	/**
	 * Returns a base class for a plugin with the given settings, providing
	 * strong typing for {@linkcode Plugin.settings | this.settings}.
	 */
	public static withSettings<const T extends PluginSettings>(settings: T): PluginBase<T> {
		abstract class WithSettings extends Plugin<T> {
			public static override readonly settings = settings;
		}

		return WithSettings;
	}

	/**
	 * The plugin's {@linkcode PluginManifest.id}.
	 */
	public readonly id: string;
	public readonly settings: SettingValues<S>;
	public readonly log: PluginLogger;
	public readonly http: PluginHttp;
	public readonly cache: PluginCache;
	public readonly channels: PluginChannels;
	public readonly users: PluginUsers;
	public readonly ui: PluginUi;

	/**
	 * Registers emote providers. A plugin can register more than one, but each
	 * one needs a unique name.
	 */
	public readonly emotes: PluginContext["emotes"];

	/**
	 * Registers the plugin's badge provider. A plugin can register only one
	 * badge provider at a time; attempting to register more than one will throw
	 * an error.
	 */
	public readonly badges: PluginContext["badges"];

	/**
	 * Registers link embeds. The first provider that matches a link wins.
	 */
	public readonly embeds: PluginContext["embeds"];

	readonly #register: (cleanup: Dispose) => void;

	public constructor(ctx: PluginContext<S>) {
		this.id = ctx.id;
		this.settings = ctx.settings;
		this.log = ctx.log;
		this.http = ctx.http;
		this.cache = ctx.cache;
		this.channels = ctx.channels;
		this.users = ctx.users;
		this.ui = ctx.ui;
		this.emotes = ctx.emotes;
		this.badges = ctx.badges;
		this.embeds = ctx.embeds;
		this.#register = (cleanup) => ctx.register(cleanup);
	}

	/**
	 * Runs when the plugin is enabled, inside an
	 * [`$effect.root`](https://svelte.dev/docs/svelte/$effect#$effect.root)
	 * that also tracks the constructor. Nested effects are stopped when the
	 * plugin is disabled. If the root effect throws, the app logs the error,
	 * removes everything the plugin registered, and calls
	 * {@linkcode onunload}.
	 */
	public abstract onload(): void;

	/**
	 * Runs when the plugin is disabled, after its effects stop and after the
	 * cleanup functions given to {@linkcode register} run. It also runs when
	 * {@linkcode onload} throws, so it must handle a plugin that only loaded
	 * partway.
	 */
	public onunload(): void {}

	/**
	 * Adds a function that runs when the plugin is disabled. Cleanup functions
	 * run in the reverse order of registration. If one throws, the app logs
	 * the error and continues with the next.
	 */
	public register(cleanup: Dispose) {
		this.#register(cleanup);
	}
}

/**
 * The class that {@linkcode Plugin.withSettings} returns.
 */
export type PluginBase<S extends PluginSettings> = (abstract new (
	ctx: PluginContext<S>,
) => Plugin<S>) & {
	readonly settings: S;
};

// oxlint-disable-next-line typescript/no-explicit-any
export type PluginConstructor = (new (ctx: PluginContext<any>) => Plugin<any>) & {
	readonly settings?: PluginSettings;
};

export interface PluginModule {
	readonly default: PluginConstructor;
}
