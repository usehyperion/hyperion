import {
	definePlugin,
	type EmoteData,
	type EmoteLoadContext,
	type EmoteSetData,
	type User,
} from "@usehyperion/plugin";
import type { ComponentProps } from "svelte";

import type { ActiveEmoteSet } from "./graphql";
import type { EmbeddedEmote, EmoteEmbedData, EventMap, SevenTvUser } from "./types";

import EmoteEmbed from "./components/EmoteEmbed.svelte";
import EmoteSetChange from "./components/EmoteSetChange.svelte";
import EmoteSetUpdate from "./components/EmoteSetUpdate.svelte";
import Icon from "./components/Icon.svelte";
import { Cosmetics, paintCss } from "./cosmetics";
import { fromEvent, fromGql, rename } from "./emotes";
import {
	activeEmoteSetQuery,
	createQuery,
	emoteQuery,
	globalEmoteSetQuery,
	globalEmoteSetVersionQuery,
	userEmoteSetsQuery,
} from "./graphql";
import logo from "./logo.svg";
import { EventSocket, type Condition } from "./socket";
import { fileUrl, twitchConnection } from "./types";

const NAME = "7TV";

interface SetVersion {
	setId: string;
	updatedAt: string;
}

interface VersionedEmotes {
	emotes: EmoteData[];
	version: SetVersion | null;
}

/**
 * A channel's 7TV account and its active emote set.
 */
interface Account {
	userId: string | null;
	setId: string | null;
}

type UpdateProps = Omit<ComponentProps<typeof EmoteSetUpdate>, "actor" | "ui">;

export default definePlugin({
	settings: {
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
	},
	setup(ctx) {
		const query = createQuery(ctx.http);
		const cosmetics = new Cosmetics();

		/**
		 * The 7TV account of each channel keyed by Twitch channel id, once
		 * it's been looked up.
		 */
		const accounts = new Map<string, Account>();

		/**
		 * The ids of the channels whose events are followed.
		 */
		const joined = new Set<string>();

		/**
		 * The 7TV user id of each signed in Twitch user, for presences.
		 */
		const selves = new Map<string, Promise<string | null>>();

		const socket = new EventSocket({
			log: ctx.log,
			onDispatch: (type, body) => {
				dispatch(type, body).catch((error) => {
					ctx.log.error(`Failed to handle ${type}`, error);
				});
			},
		});

		socket.connect();
		ctx.onDispose(() => socket.close());

		function follow(channelId: string) {
			if (!joined.has(channelId)) {
				socket.removeChannel(channelId);
				return;
			}

			const channel: Condition = { ctx: "channel", platform: "TWITCH", id: channelId };

			const events: [string, Condition][] = [
				["cosmetic.create", channel],
				["entitlement.create", channel],
			];

			const account = accounts.get(channelId);

			if (account?.setId) events.push(["emote_set.*", { object_id: account.setId }]);
			if (account?.userId) events.push(["user.update", { object_id: account.userId }]);

			socket.setChannel(channelId, events);
		}

		function setAccount(channelId: string, userId: string | null, setId: string | null) {
			const current = accounts.get(channelId);
			if (current && current.userId === userId && current.setId === setId) return;

			accounts.set(channelId, { userId, setId });
			follow(channelId);
		}

		function findChannel(matches: (account: Account) => boolean) {
			for (const [channelId, account] of accounts) {
				if (matches(account)) return channelId;
			}

			return undefined;
		}

		/**
		 * Resolves the channel's 7TV account and active emote set, following
		 * their events.
		 */
		async function activeSet<D extends boolean>(
			channelId: string,
			details: D,
			signal?: AbortSignal,
		) {
			const { users } = await query(activeEmoteSetQuery, { id: channelId, details }, signal);

			const user = users.userByConnection;
			const set = user?.style.activeEmoteSet ?? null;

			setAccount(channelId, user?.id ?? null, set?.id ?? null);

			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			return set as ActiveEmoteSet<D> | null;
		}

		/**
		 * Looks up the channel's active emote set and reloads its emotes if it
		 * changed while the channel wasn't followed.
		 */
		async function syncAccount(channelId: string) {
			try {
				const previous = accounts.get(channelId)?.setId ?? null;
				const set = await activeSet(channelId, false);
				const scope = emotes.channel(channelId);

				if (scope?.loaded && (set?.id ?? null) !== previous) {
					await scope.reload();
				}
			} catch (error) {
				// The channel still works without knowing its 7TV account.
				ctx.log.warn(`Failed to sync the emote set of ${channelId}`, error);
			}
		}

		/**
		 * Returns cached emotes immediately and checks whether their set has
		 * changed since in the background, applying the new emotes if it has.
		 */
		async function loadVersioned(
			key: string,
			load: EmoteLoadContext,
			fetchSet: (signal: AbortSignal) => Promise<VersionedEmotes>,
			fetchVersion: (signal: AbortSignal) => Promise<SetVersion | null>,
			isCurrent: (setId: string | null) => boolean,
		) {
			const entry = load.force ? null : await ctx.cache.get<VersionedEmotes>(key);

			if (entry && isCurrent(entry.version?.setId ?? null)) {
				revalidate(key, load, entry.version, fetchSet, fetchVersion).catch((error) => {
					if (!load.signal.aborted) ctx.log.warn(`Failed to revalidate ${key}`, error);
				});

				return entry.emotes;
			}

			const fetched = await fetchSet(load.signal);
			void ctx.cache.set(key, fetched);

			return fetched.emotes;
		}

		async function revalidate(
			key: string,
			load: EmoteLoadContext,
			cached: SetVersion | null,
			fetchSet: (signal: AbortSignal) => Promise<VersionedEmotes>,
			fetchVersion: (signal: AbortSignal) => Promise<SetVersion | null>,
		) {
			const version = await fetchVersion(load.signal);

			if (version?.setId === cached?.setId && version?.updatedAt === cached?.updatedAt) {
				return;
			}

			const fetched = await fetchSet(load.signal);
			void ctx.cache.set(key, fetched);

			load.update(fetched.emotes);
		}

		async function fetchGlobal(signal: AbortSignal): Promise<VersionedEmotes> {
			const { emoteSets } = await query(globalEmoteSetQuery, undefined, signal);
			const set = emoteSets.global!;

			return {
				emotes: set.emotes.items.map((item) => fromGql(item.emote, item.alias)),
				version: { setId: set.id, updatedAt: set.updatedAt },
			};
		}

		async function fetchGlobalVersion(signal: AbortSignal) {
			const { emoteSets } = await query(globalEmoteSetVersionQuery, undefined, signal);
			const set = emoteSets.global;

			return set ? { setId: set.id, updatedAt: set.updatedAt } : null;
		}

		async function fetchUserSets(user: User, signal: AbortSignal) {
			const { users } = await query(userEmoteSetsQuery, { id: user.id }, signal);
			const account = users.userByConnection;

			selves.set(user.id, Promise.resolve(account?.id ?? null));

			const sets: EmoteSetData[] = [];

			if (account?.personalEmoteSet) {
				sets.push({
					id: account.personalEmoteSet.id,
					name: `${user.displayName}: 7TV Personal Emotes`,
					emotes: account.personalEmoteSet.emotes.items.map((item) =>
						fromGql(item.emote, item.alias),
					),
				});
			}

			for (const set of account?.specialEmoteSets ?? []) {
				sets.push({
					id: set.id,
					name: set.name,
					emotes: set.emotes.items.map((item) => fromGql(item.emote, item.alias)),
				});
			}

			return sets;
		}

		const emotes = ctx.emotes.provide({
			name: NAME,
			icon: Icon,
			logo,
			enabled: () => ctx.settings.emotes,
			// Cached by set version rather than age, see loadVersioned.
			fresh: false,
			global: (load) =>
				loadVersioned("emotes:global", load, fetchGlobal, fetchGlobalVersion, () => true),
			channel: (channel, load) =>
				loadVersioned(
					`emotes:${channel.id}`,
					load,
					async (signal) => {
						const set = await activeSet(channel.id, true, signal);

						return {
							emotes:
								set?.emotes.items.map((item) => fromGql(item.emote, item.alias)) ??
								[],
							version: set && { setId: set.id, updatedAt: set.updatedAt },
						};
					},
					async (signal) => {
						const set = await activeSet(channel.id, false, signal);
						return set && { setId: set.id, updatedAt: set.updatedAt };
					},
					// Unknown until the channel's account has been resolved,
					// which happens while revalidating.
					(setId) => {
						const account = accounts.get(channel.id);
						return account?.userId == null || setId === account.setId;
					},
				),
			personal: (userId, name) => cosmetics.personalEmote(userId, name),
			userSets: (user, { signal }) => fetchUserSets(user, signal),
		});

		const badges = ctx.badges.provide({
			name: NAME,
			enabled: () => ctx.settings.badges,
		});

		ctx.users.decorate((userId) =>
			ctx.settings.paints ? cosmetics.userPaints.get(userId)?.css : undefined,
		);

		async function fetchEmbeddedEmote(id: string): Promise<EmbeddedEmote | null> {
			try {
				const { emotes } = await query(emoteQuery, { id });
				const emote = emotes.emote;
				if (!emote) return null;

				return {
					...fromGql(emote),
					listed: emote.flags.publicListed,
					owner: emote.owner?.mainConnection?.platformDisplayName ?? null,
				};
			} catch (error) {
				ctx.log.warn("Failed to fetch emote embed", error);
				return null;
			}
		}

		ctx.embeds.provide<EmoteEmbedData>({
			match(url) {
				const official = url.hostname === "7tv.app" || url.hostname.endsWith(".7tv.app");
				const [, section, id] = url.pathname.split("/");

				return official && section === "emotes" && id
					? { id, fetch: fetchEmbeddedEmote }
					: null;
			},
			component: EmoteEmbed,
		});

		function selfId() {
			const user = ctx.users.current;
			if (!user) return Promise.resolve(null);

			let id = selves.get(user.id);

			if (!id) {
				id = query(activeEmoteSetQuery, { id: user.id, details: false }).then(
					({ users }) => users.userByConnection?.id ?? null,
				);

				selves.set(user.id, id);

				// Try again next time.
				id.catch(() => selves.delete(user.id));
			}

			return id;
		}

		/**
		 * Tells 7TV the user is active in the channel so others see their
		 * cosmetics.
		 */
		async function sendPresence(channelId: string) {
			try {
				const id = await selfId();
				if (!id) return;

				await ctx.http.json(`https://7tv.io/v3/users/${id}/presences`, {
					method: "POST",
					body: {
						kind: 1,
						passive: false,
						session_id: null,
						data: { platform: "TWITCH", id: channelId },
					},
				});

				ctx.log.debug(`Presence sent in ${channelId}`);
			} catch (error) {
				ctx.log.warn("Failed to send presence", error);
			}
		}

		ctx.channels.onJoin((channel) => {
			joined.add(channel.id);
			follow(channel.id);

			void sendPresence(channel.id);

			// Loading the channel's emotes resolves its account already.
			if (ctx.settings.emotes && !emotes.channel(channel.id)?.loaded) return;

			void syncAccount(channel.id);
		});

		ctx.channels.onLeave((channel) => {
			joined.delete(channel.id);
			socket.removeChannel(channel.id);
		});

		ctx.channels.onMessageSent((channel) => {
			void sendPresence(channel.id);
		});

		/**
		 * Resolves who made a change, as a viewer of the channel.
		 */
		async function actorIn(channelId: string, actor: SevenTvUser) {
			const twitch = twitchConnection(actor);
			const channel = ctx.channels.get(channelId);

			const user =
				twitch && channel ? await ctx.channels.fetchUser(channel, twitch.id) : null;

			return user && channel ? { channel, user } : null;
		}

		const handlers: { [K in keyof EventMap]: (data: EventMap[K]) => unknown } = {
			"cosmetic.create": onCosmetic,
			"entitlement.create": onEntitlement,
			"emote_set.create": (data) => cosmetics.personalSets.set(data.id, []),
			"emote_set.update": onEmoteSetUpdate,
			"user.update": onUserUpdate,
		};

		async function dispatch(type: string, body: unknown) {
			if (!Object.hasOwn(handlers, type)) return;

			// The payload's shape is 7TV's to keep; it isn't validated.
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			const handle = handlers[type as keyof EventMap] as (data: unknown) => unknown;

			await handle(body);
		}

		function onCosmetic(cosmetic: EventMap["cosmetic.create"]) {
			if (cosmetic.kind === "BADGE") {
				const { host } = cosmetic.data;
				const file = host.files.find((f) => f.name.startsWith("4x"));
				if (!file) return;

				badges.set({
					version: cosmetic.id,
					title: cosmetic.data.name,
					description: cosmetic.data.tooltip,
					imageUrl: fileUrl(host, file),
				});

				return;
			}

			cosmetics.paints.set(cosmetic.id, {
				name: cosmetic.data.name,
				css: paintCss(cosmetic.data),
			});
		}

		function onEntitlement(entitlement: EventMap["entitlement.create"]) {
			const twitch = twitchConnection(entitlement.user);
			if (!twitch) return;

			switch (entitlement.kind) {
				case "BADGE": {
					badges.give(twitch.id, entitlement.ref_id);
					break;
				}

				case "PAINT": {
					cosmetics.userPaints.set(twitch.id, cosmetics.paints.get(entitlement.ref_id));
					break;
				}

				case "EMOTE_SET": {
					cosmetics.userPersonalSets.set(twitch.id, entitlement.ref_id);
					break;
				}
			}
		}

		async function onEmoteSetUpdate(data: EventMap["emote_set.update"]) {
			const channelId = findChannel((account) => account.setId === data.id);

			if (!channelId) {
				updatePersonalSet(data);
				return;
			}

			const scope = emotes.channel(channelId);
			if (!scope?.loaded) return;

			let last: UpdateProps | null = null;

			for (const change of data.pushed ?? []) {
				const emote = fromEvent(change.value);
				scope.set(emote);

				const added = scope.get(emote.displayName);
				if (added) last = { action: "added", emote: added };
			}

			for (const change of data.pulled ?? []) {
				const emote = scope.get(change.old_value.name);
				if (!emote) continue;

				scope.delete(change.old_value.name);
				last = { action: "removed", emote };
			}

			for (const change of data.updated ?? []) {
				const emote = scope.get(change.old_value.name);
				if (!emote) continue;

				const renamed = rename(emote, change.value.name);

				scope.delete(change.old_value.name);
				scope.set(renamed);

				last = { action: "renamed", oldName: emote.displayName, emote: renamed };
			}

			if (!last) return;

			const props = last;
			const found = await actorIn(channelId, data.actor);

			if (!found) return;

			ctx.channels.event(
				found.channel,
				EmoteSetUpdate,
				{ ...props, actor: found.user, ui: ctx.ui },
				{ type: "emote-set-update" },
			);
		}

		function updatePersonalSet(data: EventMap["emote_set.update"]) {
			const current = cosmetics.personalSets.get(data.id);
			if (!current) return;

			const pulled = new Set(data.pulled?.map((change) => change.old_value.id));

			const kept = current
				.filter((emote) => !pulled.has(emote.id))
				.map((emote) => {
					const update = data.updated?.find((change) => change.value.id === emote.id);
					return update ? rename(emote, update.value.name) : emote;
				});

			const pushed = data.pushed?.map((change) => fromEvent(change.value)) ?? [];

			cosmetics.personalSets.set(data.id, [...kept, ...pushed]);
		}

		async function onUserUpdate(data: EventMap["user.update"]) {
			const channelId = findChannel((account) => account.userId === data.id);
			if (!channelId) return;

			const account = accounts.get(channelId)!;

			const root = data.updated?.find((change) => change.key === "connections");
			if (!root) return;

			const child = root.value.find(
				(change) => change.key === "emote_set" && change.value?.id !== account.setId,
			);
			if (!child) return;

			const scope = emotes.channel(channelId);
			scope?.clear();

			// Follow the new set before fetching its emotes so its updates
			// aren't missed if the fetch fails.
			setAccount(channelId, account.userId, child.value?.id ?? null);

			const found = await actorIn(channelId, data.actor);

			if (found) {
				ctx.channels.event(
					found.channel,
					EmoteSetChange,
					{ name: child.value?.name, actor: found.user, ui: ctx.ui },
					{ type: "emote-set-change" },
				);
			}

			await scope?.reload();
		}
	},
});
