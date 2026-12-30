import type {
	BadgeData,
	BadgeProviderHandle,
	Channel,
	EmoteData,
	EmoteLoadContext,
	EmoteProviderHandle,
	EmoteSetData,
	User,
} from "@usehyperion/plugin";
import { Plugin } from "@usehyperion/plugin";

import type { CosmeticsSnapshot } from "./cosmetics";
import type { EmoteSet } from "./gql";
import type { Subscription } from "./socket";
import type {
	Dispatch,
	EmbeddedEmote,
	EmoteEmbedData,
	EmoteUpdate,
	EventMap,
	SevenTvUser,
} from "./types";
import EmoteEmbed from "./components/EmoteEmbed.svelte";
import EmoteSetChange from "./components/EmoteSetChange.svelte";
import EmoteSetUpdate from "./components/EmoteSetUpdate.svelte";
import Icon from "./components/Icon.svelte";
import { Cosmetics, COSMETICS_TTL, paintCss } from "./cosmetics";
import { fromEvent, fromGql, fromGqlSet, rename } from "./emotes";
import {
	activeEmoteSetQuery,
	createQuery,
	emoteQuery,
	globalEmoteSetQuery,
	userEmoteSetsQuery,
} from "./gql";
import logo from "./logo.svg";
import { EventSocket } from "./socket";
import { fileUrl, twitchConnection } from "./types";

export { default as package } from "../package.json" with { type: "json" };

const NAME = "7TV";
const COSMETICS_KEY = "7tv:cosmetics";

/**
 * How long to collect cosmetic changes before saving them, since busy channels get them constantly.
 */
const SAVE_DELAY = 30_000;

interface SetVersion {
	setId: string;
	updatedAt: string;
}

interface VersionedEmotes {
	emotes: EmoteData[];
	version: SetVersion | null;
}

/**
 * Fetches a set's version, along with its emotes if `details` is set.
 */
type FetchSet = (details: boolean, signal: AbortSignal) => Promise<VersionedEmotes>;

/**
 * A channel's 7TV account and its active emote set.
 */
interface Account {
	userId: string | null;
	setId: string | null;
}

/**
 * A set from a query that includes its emotes only when asked for details.
 */
interface QueriedSet {
	id: string;
	updatedAt: string;
	emotes?: EmoteSet["emotes"];
}

function versioned(set: QueriedSet | null): VersionedEmotes {
	return {
		emotes: set?.emotes ? fromGqlSet(set.emotes) : [],
		version: set && {
			setId: set.id,
			updatedAt: set.updatedAt,
		},
	};
}

export default class SevenTv extends Plugin.withSettings({
	emotes: {
		type: "switch",
		label: "Enable emotes",
		description: "Show and autocomplete emotes from 7TV, including personal emotes.",
		default: true,
	},
	badges: {
		type: "switch",
		label: "Enable badges",
		description: "Show badges from 7TV.",
		default: true,
	},
	paints: {
		type: "switch",
		label: "Paint usernames",
		description: "Style usernames with 7TV paints if the user has one.",
		default: true,
	},
}) {
	readonly #query = createQuery(this.http);
	readonly #cosmetics = new Cosmetics();

	/**
	 * The 7TV account of each channel keyed by Twitch channel id, once it's been looked up.
	 */
	readonly #accounts = new Map<string, Account>();

	/**
	 * The ids of the channels whose events are followed.
	 */
	readonly #joined = new Set<string>();

	/**
	 * The 7TV user id of each signed in Twitch user, for presences.
	 */
	readonly #selves = new Map<string, Promise<string | null>>();

	/**
	 * The emotes linked in chat keyed by their id.
	 */
	readonly #embeddedEmotes = new Map<string, Promise<EmbeddedEmote | null>>();

	readonly #socket = new EventSocket({
		log: this.log,
		onDispatch: (dispatch) => {
			this.#dispatch(dispatch).catch((error) => {
				this.log.error(`Failed to handle ${dispatch.type}`, error);
			});
		},
	});

	#emoteProvider!: EmoteProviderHandle;
	#badgeProvider!: BadgeProviderHandle;

	#saveTimeout: ReturnType<typeof setTimeout> | undefined;

	public override onunload() {
		this.#socket.close();

		if (this.#saveTimeout) {
			this.#saveCosmetics();
		}
	}

	public onload() {
		this.#emoteProvider = this.emotes.provide({
			name: NAME,
			icon: Icon,
			logo,
			enabled: () => this.settings.emotes,
			// Cached by set version rather than age, see #loadVersioned.
			fresh: false,
			global: (load) => this.#globalEmotes(load),
			channel: (channel, load) => this.#channelEmotes(channel, load),
			personal: (userId, name) => this.#cosmetics.personalEmote(userId, name),
			userSets: (user, { signal }) => this.#fetchUserSets(user, signal),
		});

		this.#badgeProvider = this.badges.provide({
			name: NAME,
			enabled: () => this.settings.badges,
		});

		this.users.decorate((userId) =>
			this.settings.paints ? this.#cosmetics.paint(userId)?.css : undefined,
		);

		this.embeds.provide({
			match: (url) => this.#matchEmbed(url),
			component: EmoteEmbed,
		});

		// Registered after the providers since it runs right away for the
		// channels that are already joined.
		this.channels.on("join", (channel) => this.#join(channel));
		this.channels.on("leave", (channel) => this.#leave(channel));
		this.channels.on("messageSent", (channel) => void this.#sendPresence(channel.id));

		// Connects afterwards so that live events always override what was restored.
		void this.#restoreCosmetics().finally(() => this.#socket.connect());
	}

	async #restoreCosmetics() {
		const snapshot = await this.cache.get<CosmeticsSnapshot>(COSMETICS_KEY);

		if (!snapshot) {
			return;
		}

		this.#cosmetics.restore(snapshot);

		for (const [, badge] of snapshot.badges) {
			this.#badgeProvider.set(badge);
		}

		for (const [userId, { BADGE }] of snapshot.users) {
			if (BADGE) {
				this.#badgeProvider.give(userId, BADGE);
			}
		}
	}

	#scheduleSave() {
		this.#saveTimeout ??= setTimeout(() => this.#saveCosmetics(), SAVE_DELAY);
	}

	#saveCosmetics() {
		clearTimeout(this.#saveTimeout);
		this.#saveTimeout = undefined;

		void this.cache.set(COSMETICS_KEY, this.#cosmetics.snapshot(), COSMETICS_TTL);
	}

	#join(channel: Channel) {
		this.#joined.add(channel.id);
		this.#follow(channel.id);

		void this.#sendPresence(channel.id);

		// Loading the channel's emotes resolves its account already.
		if (this.settings.emotes && !this.#emoteProvider.channel(channel.id)?.loaded) {
			return;
		}

		void this.#syncAccount(channel.id);
	}

	#leave(channel: Channel) {
		this.#joined.delete(channel.id);
		this.#socket.subscribe(channel.id, []);
	}

	#follow(channelId: string) {
		if (!this.#joined.has(channelId)) {
			this.#socket.subscribe(channelId, []);
			return;
		}

		const channel = { ctx: "channel", platform: "TWITCH", id: channelId };
		const { userId, setId } = this.#accounts.get(channelId) ?? {};

		const subscriptions: Subscription[] = [
			{ type: "cosmetic.create", condition: channel },
			{ type: "entitlement.create", condition: channel },
			{ type: "entitlement.delete", condition: channel },
		];

		if (setId) {
			subscriptions.push({ type: "emote_set.*", condition: { object_id: setId } });
		}

		if (userId) {
			subscriptions.push({ type: "user.update", condition: { object_id: userId } });
		}

		this.#socket.subscribe(channelId, subscriptions);
	}

	#setAccount(channelId: string, userId: string | null, setId: string | null) {
		const current = this.#accounts.get(channelId);

		if (current && current.userId === userId && current.setId === setId) {
			return;
		}

		this.#accounts.set(channelId, { userId, setId });
		this.#follow(channelId);
	}

	#findChannel(matches: (account: Account) => boolean) {
		for (const [channelId, account] of this.#accounts) {
			if (matches(account)) {
				return channelId;
			}
		}

		return undefined;
	}

	/**
	 * Resolves the channel's 7TV account and active emote set so their events can be followed.
	 */
	async #activeSet(channelId: string, details: boolean, signal?: AbortSignal) {
		const { users } = await this.#query(
			activeEmoteSetQuery,
			{ id: channelId, details },
			signal,
		);

		const user = users.userByConnection;
		const set = user?.style.activeEmoteSet ?? null;

		this.#setAccount(channelId, user?.id ?? null, set?.id ?? null);

		return set;
	}

	/**
	 * Looks up the channel's active emote set and reloads its emotes if it changed while the
	 * channel wasn't followed.
	 */
	async #syncAccount(channelId: string) {
		try {
			const previous = this.#accounts.get(channelId)?.setId ?? null;
			const set = await this.#activeSet(channelId, false);
			const scope = this.#emoteProvider.channel(channelId);

			if (scope?.loaded && (set?.id ?? null) !== previous) {
				await scope.reload();
			}
		} catch (error) {
			// The channel still works without knowing its 7TV account.
			this.log.warn(`Failed to sync the emote set of ${channelId}`, error);
		}
	}

	#globalEmotes(load: EmoteLoadContext) {
		return this.#loadVersioned("emotes:global", load, async (details, signal) => {
			const { emoteSets } = await this.#query(globalEmoteSetQuery, { details }, signal);

			if (!emoteSets.global) {
				throw new Error("The global emote set is missing");
			}

			return versioned(emoteSets.global);
		});
	}

	#channelEmotes(channel: Channel, load: EmoteLoadContext) {
		return this.#loadVersioned(
			`emotes:${channel.id}`,
			load,
			async (details, signal) => {
				return versioned(await this.#activeSet(channel.id, details, signal));
			},
			// Unknown until the channel's account has been resolved, which
			// happens while revalidating.
			(setId) => {
				const account = this.#accounts.get(channel.id);
				return account?.userId == null || setId === account.setId;
			},
		);
	}

	/**
	 * Returns cached emotes immediately and checks whether their set has changed since in the
	 * background, applying the new emotes if it has.
	 */
	async #loadVersioned(
		key: string,
		load: EmoteLoadContext,
		fetchSet: FetchSet,
		isCurrent = (_setId: string | null) => true,
	) {
		const entry = load.force ? null : await this.cache.get<VersionedEmotes>(key);

		if (entry && isCurrent(entry.version?.setId ?? null)) {
			this.#revalidate(key, load, entry.version, fetchSet).catch((error) => {
				if (!load.signal.aborted) {
					this.log.warn(`Failed to revalidate ${key}`, error);
				}
			});

			return entry.emotes;
		}

		return this.#fetchEmotes(key, load.signal, fetchSet);
	}

	async #revalidate(
		key: string,
		load: EmoteLoadContext,
		cached: SetVersion | null,
		fetchSet: FetchSet,
	) {
		const { version } = await fetchSet(false, load.signal);

		if (version?.setId !== cached?.setId || version?.updatedAt !== cached?.updatedAt) {
			load.update(await this.#fetchEmotes(key, load.signal, fetchSet));
		}
	}

	async #fetchEmotes(key: string, signal: AbortSignal, fetchSet: FetchSet) {
		const fetched = await fetchSet(true, signal);
		void this.cache.set(key, fetched);

		return fetched.emotes;
	}

	async #fetchUserSets(user: User, signal: AbortSignal) {
		const { users } = await this.#query(userEmoteSetsQuery, { id: user.id }, signal);
		const account = users.userByConnection;

		this.#selves.set(user.id, Promise.resolve(account?.id ?? null));

		const personal = account?.personalEmoteSet && {
			...account.personalEmoteSet,
			name: "Personal",
		};

		return [personal, ...(account?.specialEmoteSets ?? [])]
			.filter((set) => set != null)
			.map((set): EmoteSetData => ({
				id: set.id,
				name: set.name,
				emotes: fromGqlSet(set.emotes),
			}));
	}

	#matchEmbed(url: URL): EmoteEmbedData | null {
		const official = url.hostname === "7tv.app" || url.hostname.endsWith(".7tv.app");
		const [, section, id] = url.pathname.split("/");

		return official && section === "emotes" && id
			? { id, fetch: (emoteId) => this.#embeddedEmote(emoteId) }
			: null;
	}

	#embeddedEmote(id: string) {
		return this.#embeddedEmotes.getOrInsertComputed(id, () => this.#fetchEmbeddedEmote(id));
	}

	async #fetchEmbeddedEmote(id: string): Promise<EmbeddedEmote | null> {
		try {
			const { emotes } = await this.#query(emoteQuery, { id });
			const emote = emotes.emote;

			if (!emote) {
				return null;
			}

			return {
				...fromGql(emote),
				listed: emote.flags.publicListed,
				owner: emote.owner?.mainConnection?.platformDisplayName ?? null,
			};
		} catch (error) {
			// Let the next mount retry.
			this.#embeddedEmotes.delete(id);
			this.log.warn("Failed to fetch emote embed", error);
			return null;
		}
	}

	#selfId() {
		const user = this.users.current;

		if (!user) {
			return Promise.resolve(null);
		}

		let id = this.#selves.get(user.id);

		if (!id) {
			id = this.#query(activeEmoteSetQuery, { id: user.id, details: false }).then(
				({ users }) => users.userByConnection?.id ?? null,
			);

			this.#selves.set(user.id, id);

			// Try again next time.
			id.catch(() => this.#selves.delete(user.id));
		}

		return id;
	}

	/**
	 * Tells 7TV the user is active in the channel so others see their cosmetics.
	 */
	async #sendPresence(channelId: string) {
		try {
			const id = await this.#selfId();

			if (!id) {
				return;
			}

			await this.http.json(`https://7tv.io/v3/users/${id}/presences`, {
				method: "POST",
				body: {
					kind: 1,
					passive: false,
					session_id: null,
					data: { platform: "TWITCH", id: channelId },
				},
			});

			this.log.debug(`Presence sent in ${channelId}`);
		} catch (error) {
			this.log.warn("Failed to send presence", error);
		}
	}

	/**
	 * Resolves who made a change, as a viewer of the channel.
	 */
	async #actorIn(channelId: string, actor: SevenTvUser) {
		const twitch = twitchConnection(actor);
		const channel = this.channels.get(channelId);

		const user = twitch && channel ? await this.channels.fetchUser(channel, twitch.id) : null;

		return user && channel ? { channel, user } : null;
	}

	async #dispatch(dispatch: Dispatch) {
		switch (dispatch.type) {
			case "cosmetic.create": {
				this.#onCosmetic(dispatch.body.object);
				break;
			}

			case "entitlement.create": {
				this.#onEntitlement(dispatch.body.object);
				break;
			}

			case "entitlement.delete": {
				this.#onEntitlementDelete(dispatch.body.object);
				break;
			}

			case "emote_set.create": {
				this.#cosmetics.personalSets.set(dispatch.body.object.id, []);
				break;
			}

			case "emote_set.update": {
				await this.#onEmoteSetUpdate(dispatch.body);
				break;
			}

			case "user.update": {
				await this.#onUserUpdate(dispatch.body);
				break;
			}
		}
	}

	#onCosmetic(cosmetic: EventMap["cosmetic.create"]) {
		if (cosmetic.kind === "BADGE") {
			const { host } = cosmetic.data;
			const file = host.files.find((f) => f.name.startsWith("4x"));

			if (!file) {
				return;
			}

			const badge: BadgeData = {
				version: cosmetic.id,
				title: cosmetic.data.name,
				description: cosmetic.data.tooltip,
				imageUrl: fileUrl(host, file),
			};

			this.#cosmetics.badges.set(cosmetic.id, badge);
			this.#badgeProvider.set(badge);

			return;
		}

		this.#cosmetics.paints.set(cosmetic.id, {
			name: cosmetic.data.name,
			css: paintCss(cosmetic.data),
		});
	}

	#onEntitlement(entitlement: EventMap["entitlement.create"]) {
		const twitch = twitchConnection(entitlement.user);

		if (!twitch) {
			return;
		}

		this.#cosmetics.equip(twitch.id, entitlement.kind, entitlement.ref_id);

		if (entitlement.kind === "BADGE") {
			this.#badgeProvider.revoke(twitch.id);
			this.#badgeProvider.give(twitch.id, entitlement.ref_id);
		}

		this.#scheduleSave();
	}

	#onEntitlementDelete(entitlement: EventMap["entitlement.delete"]) {
		const twitch = twitchConnection(entitlement.user);

		if (!twitch) {
			return;
		}

		this.#cosmetics.unequip(twitch.id, entitlement.kind, entitlement.ref_id);

		if (entitlement.kind === "BADGE") {
			this.#badgeProvider.revoke(twitch.id, entitlement.ref_id);
		}

		this.#scheduleSave();
	}

	async #onEmoteSetUpdate(data: EventMap["emote_set.update"]) {
		const channelId = this.#findChannel((account) => account.setId === data.id);

		if (!channelId) {
			this.#updatePersonalSet(data);
			return;
		}

		const scope = this.#emoteProvider.channel(channelId);

		if (!scope?.loaded) {
			return;
		}

		let last: EmoteUpdate | null = null;

		for (const change of data.pushed ?? []) {
			const emote = fromEvent(change.value);
			scope.set(emote);

			const added = scope.get(emote.displayName);

			if (added) {
				last = { action: "added", emote: added };
			}
		}

		for (const change of data.pulled ?? []) {
			const emote = scope.get(change.old_value.name);

			if (!emote) {
				continue;
			}

			scope.delete(change.old_value.name);
			last = { action: "removed", emote };
		}

		for (const change of data.updated ?? []) {
			const emote = scope.get(change.old_value.name);

			if (!emote) {
				continue;
			}

			const renamed = rename(emote, change.value.name);

			scope.delete(change.old_value.name);
			scope.set(renamed);

			last = {
				action: "renamed",
				oldName: emote.displayName,
				emote: renamed,
			};
		}

		if (!last) {
			return;
		}

		const found = await this.#actorIn(channelId, data.actor);

		if (!found) {
			return;
		}

		this.channels.event(
			found.channel,
			EmoteSetUpdate,
			{ ...last, actor: found.user, ui: this.ui },
			{ type: "emote-set-update" },
		);
	}

	#updatePersonalSet(data: EventMap["emote_set.update"]) {
		const current = this.#cosmetics.personalSets.get(data.id);

		if (!current) {
			return;
		}

		const pulled = new Set(data.pulled?.map((change) => change.old_value.id));

		const kept = current
			.filter((emote) => !pulled.has(emote.id))
			.map((emote) => {
				const update = data.updated?.find((change) => change.value.id === emote.id);
				return update ? rename(emote, update.value.name) : emote;
			});

		const pushed = data.pushed?.map((change) => fromEvent(change.value)) ?? [];

		this.#cosmetics.personalSets.set(data.id, [...kept, ...pushed]);
		this.#scheduleSave();
	}

	async #onUserUpdate(data: EventMap["user.update"]) {
		const channelId = this.#findChannel((account) => account.userId === data.id);

		if (!channelId) {
			return;
		}

		const account = this.#accounts.get(channelId)!;

		const root = data.updated?.find((change) => change.key === "connections");

		if (!root) {
			return;
		}

		const child = root.value.find(
			(change) => change.key === "emote_set" && change.value?.id !== account.setId,
		);

		if (!child) {
			return;
		}

		const scope = this.#emoteProvider.channel(channelId);
		scope?.clear();

		// Follow the new set before fetching its emotes so its updates aren't
		// missed if the fetch fails.
		this.#setAccount(channelId, account.userId, child.value?.id ?? null);

		const found = await this.#actorIn(channelId, data.actor);

		if (found) {
			this.channels.event(
				found.channel,
				EmoteSetChange,
				{ name: child.value?.name, actor: found.user, ui: this.ui },
				{ type: "emote-set-change" },
			);
		}

		await scope?.reload();
	}
}
