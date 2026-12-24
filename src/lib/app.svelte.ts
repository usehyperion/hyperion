import { invoke, Channel as IpcChannel } from "@tauri-apps/api/core";

import { goto } from "$app/navigation";
import { page } from "$app/state";

import type { NotificationOptions, NotificationResponse } from "./chat/notifications";
import type { Channel } from "./models/channel.svelte";
import type { Followed } from "./models/current-user.svelte";
import type { User } from "./models/user.svelte";
import type { ViewData, ViewTab } from "./splits/tabs";
import type { SplitDirection } from "./splits/types";
import type { IrcMessage } from "./twitch/irc";
import type { PubSubMessage } from "./twitch/pubsub";
import { dispatch } from "./handlers";
import { log } from "./log";
import { BadgeManager } from "./managers/badge-manager";
import { ChannelManager } from "./managers/channel-manager";
import { EmoteManager } from "./managers/emote-manager";
import { CurrentUser } from "./models/current-user.svelte";
import { settings } from "./settings";
import { storage } from "./shell/stores";
import { SplitController } from "./splits/controller.svelte";
import { channelTab, userCardTab } from "./splits/tabs";
import { TwitchClient } from "./twitch/client";
import { shared } from "./util/resource";

export interface Account {
	id: string;
	login: string;
	accessToken: string;
}

interface StoredAuth {
	accessToken: string;
	userId: string | null;
}

const CONNECT_RETRY_MIN = 1000;
const CONNECT_RETRY_MAX = 60 * 1000;

class App {
	public readonly twitch = new TwitchClient(() => {
		this.expireSession().catch(log.swallow("Failed to end the revoked session"));
	});

	public readonly channels = new ChannelManager(this.twitch);

	public readonly splits = new SplitController<ViewData>({
		onChange: (layout) => {
			storage.state.layout = layout;
		},
		onClose: (tabs) => {
			this.#leaveClosed(tabs).catch(log.swallow("Failed to leave closed channels"));
		},
	});

	/**
	 * Provider-specific global emotes.
	 */
	public readonly emotes = new EmoteManager("global", (provider) => provider.global);

	/**
	 * Provider-specific global badges.
	 */
	public readonly badges = new BadgeManager(this.twitch);

	public readonly connect = shared(() => this.#connectUntilReady());

	public user = $state<CurrentUser | null>(null);

	readonly #endSession = shared(() => this.#teardown());

	#connected = false;
	#ready = Promise.withResolvers<void>();

	/**
	 * The ids of the channels the current user followed as of the last sync.
	 */
	#followed = new Set<string>();

	/**
	 * Resolves once the backend connections are established.
	 */
	public get ready() {
		return this.#ready.promise;
	}

	/**
	 * The channel shown in the focused pane.
	 */
	public get focused() {
		const pane = this.splits.focused;
		const tab = pane?.tabs.find((tab) => tab.id === pane.active);

		return tab?.data.type === "channel" ? (this.channels.get(tab.id) ?? null) : null;
	}

	/**
	 * Shows a system notification. Resolves with the user's response, or `null` if the notification
	 * couldn't be shown.
	 *
	 * It only resolves once the user responds, which may be never, so don't await it where that
	 * would hold up other work.
	 */
	public async notify(options: NotificationOptions) {
		try {
			return await invoke<NotificationResponse>("notify", { options });
		} catch (error) {
			log.warn("Failed to show notification", error);
			return null;
		}
	}

	/**
	 * Restores the session stored by the backend. Resolves to the signed in user or `null` if they
	 * have to sign in again.
	 */
	public async restoreSession() {
		if (this.user) {
			return this.user;
		}

		const credentials = await invoke<StoredAuth | null>("get_auth");

		if (!credentials) {
			storage.state.user = null;
			return null;
		}

		const { user } = storage.state;

		// The saved user is from an earlier login if the last one couldn't be saved.
		if (!user || (credentials.userId && credentials.userId !== user.id)) {
			return null;
		}

		this.twitch.token = credentials.accessToken;
		this.user = new CurrentUser(this.twitch.users.from(user));

		return this.user;
	}

	public async completeLogin(account: Account) {
		this.twitch.token = account.accessToken;

		const user = await this.twitch.users.fetch(account.id);
		this.user = new CurrentUser(user);
		storage.state.user = user.data;

		log.info(`Logged in as ${account.login}`);

		await goto("/", { refreshAll: true });
	}

	public async logOut() {
		await this.#endSession();
		log.info("User logged out");
	}

	public async expireSession() {
		log.warn("Twitch credentials were revoked, returning to login");
		await this.#endSession();
	}

	/**
	 * Loads what the signed in user needs. Each load runs once and is retried on the next call if
	 * it failed.
	 */
	public async load(user: CurrentUser) {
		// The two requests below are not awaited so they don't stall startup.
		user.loadModerating().catch(log.swallow("Failed to load moderated channels"));
		this.#refreshProfile(user).catch(log.swallow("Failed to refresh the user's profile"));

		if (!this.channels.has(user.id)) {
			this.channels.add(user);
		}

		// Follows can arrive after logging out or switching accounts, e.g. from
		// a background revalidation, and must not leak into the next session.
		const syncFollowing = (follows: Followed[]) => {
			if (this.user === user) {
				this.#syncFollowing(follows);
			}
		};

		user.onFollowingRevalidated = syncFollowing;
		user.loadWhispers().catch(log.swallow("Failed to load whispers"));

		await Promise.all([
			user
				.loadFollowing()
				.then(syncFollowing, log.swallow("Failed to load followed channels")),
			this.emotes.fetch(),
			this.badges.fetch(),
		]);
	}

	/**
	 * Joins the channel and shows it in the focused pane unless it's already part of the layout.
	 */
	public async open(channel: Channel) {
		// Start joining before updating the layout so the tab shows the
		// joining state right away.
		const joining = channel.join();
		this.splits.open(channelTab(channel));

		await Promise.all([joining, this.#showSplits()]);
	}

	/**
	 * Joins the channel and splits the focused pane with it.
	 */
	public async openSplit(channel: Channel, direction: SplitDirection) {
		const focused = this.splits.focused;

		if (!focused) {
			return;
		}

		const joining = channel.join();
		this.splits.open(channelTab(channel), { paneId: focused.id, direction });

		await Promise.all([joining, this.#showSplits()]);
	}

	/**
	 * Shows the user's card in a split beside the focused pane, or in the pane itself if it's
	 * empty.
	 */
	public async openUserCard(user: User, channel: Channel) {
		const tab = userCardTab(user, channel);
		const { focused } = this.splits;

		if (focused?.tabs.length && !this.splits.paneOf(tab.id)) {
			this.splits.open(tab, { paneId: focused.id, direction: "right" });
		} else {
			this.splits.open(tab);
		}

		await this.#showSplits();
	}

	/**
	 * Opens a channel by login, adding it as ephemeral if it isn't known yet.
	 */
	public async openByLogin(login: string) {
		const channel = await this.channels.resolveLogin(login);
		await this.open(channel);

		return channel;
	}

	/**
	 * Leaves the channel and removes it from the layout.
	 */
	public async leave(channel: Channel) {
		this.splits.closeTab(channel.id);
		await channel.leave();
	}

	/**
	 * Leaves an ephemeral channel and forgets it.
	 */
	public async remove(channel: Channel) {
		await this.leave(channel);
		this.channels.delete(channel.id);
	}

	#showSplits() {
		return page.url.pathname === "/" ? null : goto("/");
	}

	/**
	 * Adds the followed channels that aren't known yet and updates whether the known ones are live.
	 * Channels that are no longer followed are removed unless they're in use.
	 */
	#syncFollowing(follows: Followed[]) {
		const ids = new Set<string>();

		for (const { user, stream } of follows) {
			ids.add(user.id);

			const channel = this.channels.get(user.id);

			if (channel) {
				channel.stream.update(stream);
			} else {
				this.channels.add(user, stream);
			}
		}

		for (const id of this.#followed) {
			if (ids.has(id) || id === this.user?.id || this.splits.paneOf(id)) {
				continue;
			}

			const channel = this.channels.get(id);

			if (channel && channel.status === "idle") {
				this.channels.delete(id);
			}
		}

		this.#followed = ids;
	}

	async #connectUntilReady() {
		for (let delay = CONNECT_RETRY_MIN; this.user && !this.#connected;) {
			try {
				// Attempts are sequential by design.
				// oxlint-disable-next-line no-await-in-loop
				await this.#connect();
			} catch (error) {
				log.warn(`Failed to connect, retrying in ${delay / 1000}s`, error);

				// oxlint-disable-next-line no-await-in-loop
				await new Promise((resolve) => setTimeout(resolve, delay));
				delay = Math.min(delay * 2, CONNECT_RETRY_MAX);
			}
		}
	}

	async #connect() {
		const irc = new IpcChannel<IrcMessage>(async (message) => {
			await dispatch("irc", message);
		});

		const pubsub = new IpcChannel<PubSubMessage>(async (message) => {
			await dispatch("pubsub", message);
		});

		await Promise.all([
			invoke("connect_irc", { channel: irc }),
			invoke("connect_pubsub", { channel: pubsub }),
		]);

		this.#connected = true;
		this.#ready.resolve();

		log.info("All connections established");
	}

	#reset() {
		if (this.user) {
			this.user.onFollowingRevalidated = null;
		}

		this.#connected = false;
		this.#ready = Promise.withResolvers();
		this.#followed.clear();

		this.user = null;
		this.twitch.token = null;

		this.channels.clear();
		this.emotes.clear();
		this.badges.clear();
	}

	async #teardown() {
		this.twitch.token = null;

		await Promise.allSettled(this.channels.values().map((channel) => channel.leave()));

		this.#reset();
		storage.state.user = null;

		try {
			// Drop the backend credentials and keyring entry too, otherwise the
			// next load restores the session and logs back in.
			await invoke("clear_session");
		} finally {
			await goto("/auth/login");
		}
	}

	async #refreshProfile(user: CurrentUser) {
		await user.loadProfile();

		// Logged out or switched accounts meanwhile.
		if (this.user !== user) {
			return;
		}

		storage.state.user = user.data;
	}

	async #leaveClosed(tabs: ViewTab[]) {
		if (!settings.state["splits.leaveOnClose"]) {
			return;
		}

		await Promise.all(
			tabs.flatMap((tab) => {
				const channel = tab.data.type === "channel" && this.channels.get(tab.id);
				return channel ? [channel.leave()] : [];
			}),
		);
	}
}

export const app = new App();
