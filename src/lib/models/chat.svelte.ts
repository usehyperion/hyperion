import type { TokenInputController } from "@ui-sdk/core/token-input";
import type { Component, ComponentProps } from "svelte";
import { invoke } from "@tauri-apps/api/core";
import { SvelteMap } from "svelte/reactivity";

import { app } from "#lib/app.svelte.ts";
import { execute } from "#lib/commands/index.ts";
import Notice from "#lib/components/message/events/Notice.svelte";
import { CommandError } from "#lib/errors/command-error.ts";
import {
	pinMessageMutation,
	sendAnnouncementMutation,
	sendMessageMutation,
	sendPinnedMessageMutation,
	shieldModeMutation,
	updateChatSettingsMutation,
	updateChatSubOnlyModeMutation,
} from "#lib/graphql/twitch.ts";
import { log } from "#lib/log.ts";
import { RedemptionManager } from "#lib/managers/redemption-manager.ts";
import { channelEvents } from "#lib/plugins/registry.ts";
import { settings } from "#lib/settings.ts";

import type { Channel } from "./channel.svelte";
import type { EventMeta } from "./message/event-message";
import type { Message } from "./message/message.svelte";
import type { UserMessage } from "./message/user-message.svelte";
import { EventMessage } from "./message/event-message";
import { Pin } from "./pin.svelte";

export const MAX_MESSAGES = 2000;

// Chats left scrolled up and unattended would otherwise grow forever.
export const MAX_PAUSED_MESSAGES = MAX_MESSAGES + 1000;

// Removing from the start shifts every message after it, so trimming leaves
// some room to avoid doing it for every new message.
const TRIM_BATCH = 100;

const RATE_LIMIT_WINDOW = 30 * 1000;
const RATE_LIMIT_GRACE = 1000;

export interface ChatMode {
	unique: boolean;
	subOnly: boolean;
	emoteOnly: boolean;

	/**
	 * Minutes an account must have followed to chat (0 for any follower), or `null` when
	 * follower-only mode is off.
	 */
	followerOnly: number | null;

	/**
	 * Seconds between messages; 0 when slow mode is off.
	 */
	slow: number;
}

export interface ChatSettings {
	unique?: boolean;
	emoteOnly?: boolean;
	followerOnly?: boolean;
	followerOnlyDuration?: number;
	slow?: number;
}

interface SendOptions {
	/**
	 * Sends the message as is without checking if it's a command.
	 *
	 * @default false
	 */
	raw?: boolean;

	/**
	 * Sends the message and pins it.
	 *
	 * @default false
	 */
	pin?: boolean;

	/**
	 * The message to reply to. Defaults to the current reply target, which is cleared on send.
	 */
	replyTo?: UserMessage;
}

export class Chat {
	public readonly redemptions = new RedemptionManager();

	public mode: ChatMode;
	public messages = $state.raw<Message[]>([]);

	/**
	 * How many messages are kept. The oldest are dropped as new ones arrive, up to
	 * {@linkcode MAX_PAUSED_MESSAGES} while {@linkcode paused}.
	 */
	public maxMessages = MAX_MESSAGES;

	/**
	 * What the current user has entered in the chat.
	 */
	public history: string[] = [];
	public input = $state<TokenInputController | null>(null);

	public value = $state("");
	public pinned = $state<Pin | null>(null);

	/**
	 * The message the current user is replying to, if any.
	 */
	public replyTarget = $state<UserMessage | null>(null);

	/**
	 * The message last jumped to with {@linkcode jumpTo}, cleared shortly after.
	 */
	public jumpTarget = $state.raw<{ id: string } | null>(null);

	#messages = new SvelteMap<string, Message>();
	#paused = false;
	#jumpTimeout: ReturnType<typeof setTimeout> | undefined;

	#heldRecent: Message[] | null = null;

	#bypassNext = false;

	#lastSent: string | null = null;
	#lastRecentAt: number | null = null;

	// Timestamps of last messages sent by normal/elevated users.
	#lastMessage: number[] = [];
	#lastMessageElevated: number[] = [];

	public constructor(public readonly channel: Channel) {
		this.mode = $state({
			emoteOnly: false,
			unique: false,
			slow: 0,
			followerOnly: null,
			subOnly: false,
		});
	}

	/**
	 * Whether the user has scrolled up. Messages are only trimmed past
	 * {@linkcode MAX_PAUSED_MESSAGES} meanwhile so that the ones being read stay in place.
	 */
	public get paused() {
		return this.#paused;
	}

	public set paused(value: boolean) {
		this.#paused = value;
		this.#trim();
	}

	public add(message: Message) {
		if (this.#messages.has(message.id)) {
			return this;
		}

		this.#messages.set(message.id, message);

		if (message.recent && this.#heldRecent) {
			this.#heldRecent.push(message);
		} else if (message.recent) {
			this.#insertRecent([message]);
		} else {
			this.messages = [...this.messages, message];
			this.#trim();
		}

		return this;
	}

	public async batchRecent(load: () => Promise<void>) {
		const held: Message[] = [];
		this.#heldRecent = held;

		try {
			await load();
		} finally {
			// A reset meanwhile already discarded them.
			if (this.#heldRecent === held) {
				this.#heldRecent = null;
				this.#insertRecent(held);
			}
		}
	}

	public get(id: string) {
		return this.#messages.get(id);
	}

	/**
	 * Whether a message with the given id is in the chat.
	 */
	public has(id: string) {
		return this.#messages.has(id);
	}

	/**
	 * Scrolls to and briefly highlights the message with the given id if it's in the chat.
	 */
	public jumpTo(id: string) {
		if (!this.#messages.has(id)) {
			return false;
		}

		clearTimeout(this.#jumpTimeout);

		// This uses an object instead of a string so that Svelte will update
		// the value even if the same id is jumped to again.
		this.jumpTarget = { id };
		this.#jumpTimeout = setTimeout(() => (this.jumpTarget = null), 1500);

		return true;
	}

	public repost(message: Message) {
		const index = this.messages.indexOf(message);

		if (index === -1) {
			return this;
		}

		this.messages = [...this.messages.toSpliced(index, 1), message];

		if (this.#lastRecentAt !== null && index <= this.#lastRecentAt) {
			this.#lastRecentAt--;
		}

		return this;
	}

	/**
	 * Adds a channel event rendered by the given component.
	 */
	public event<C extends Component<any>>(
		component: C,
		props: ComponentProps<C>,
		meta?: Partial<EventMeta>,
	) {
		return this.add(new EventMessage(this.channel, component, props, meta));
	}

	/**
	 * Adds a plain text system notice.
	 */
	public notice(text: string, meta?: Partial<EventMeta>) {
		return this.event(Notice, { text }, meta);
	}

	public deleteMessages(id?: string) {
		for (const message of [this.messages, this.#heldRecent ?? []].flat()) {
			if (message.isUser() && (!id || message.author.id === id)) {
				message.deleted = true;
			}
		}
	}

	public async clear() {
		await invoke("privmsg", {
			channel: this.channel.user.username,
			message: "/clear",
		});
	}

	public reset() {
		this.#bypassNext = false;
		this.#lastSent = null;
		this.#lastRecentAt = null;
		this.#heldRecent = null;
		this.replyTarget = null;
		this.jumpTarget = null;
		this.messages = [];
		this.history = [];

		this.#messages.clear();

		this.setPin(null);

		this.redemptions.clear();
	}

	public async announce(message: string) {
		await this.channel.client.gql(sendAnnouncementMutation, {
			channel: this.channel.id,
			message,
		});
	}

	public async pin(id: string) {
		await this.channel.client.gql(pinMessageMutation, {
			channel: this.channel.id,
			message: id,
		});

		await this.fetchPinned();
	}

	public async fetchPinned() {
		const pin = await Pin.fetch(this);

		if (pin && this.pinned?.message.id === pin.message.id) {
			pin.hidden = this.pinned.hidden;
		}

		this.setPin(pin);
	}

	/**
	 * Replaces the pinned message, discarding the previous one.
	 */
	public setPin(pin: Pin | null) {
		this.pinned?.dispose();
		this.pinned = pin;
	}

	/**
	 * Removes the pinned message if it is still the given one.
	 */
	public clearPin(pin: Pin) {
		if (this.pinned === pin) {
			this.setPin(null);
		}
	}

	public async setShieldMode(active = true) {
		await this.channel.client.gql(shieldModeMutation, {
			channel: this.channel.id,
			mode: active ? "SHIELD" : "DEFAULT",
		});
	}

	public async setSubOnly(subOnly: boolean) {
		await this.channel.client.gql(updateChatSubOnlyModeMutation, {
			channel: this.channel.id,
			subOnly,
		});
	}

	public async updateSettings(settings: ChatSettings) {
		const slowDuration = settings.slow ?? this.mode.slow;
		const isFollowerOnly = settings.followerOnly ?? this.mode.followerOnly !== null;

		await this.channel.client.gql(updateChatSettingsMutation, {
			input: {
				channelID: this.channel.id,
				followersOnlyDurationMinutes: isFollowerOnly
					? (settings.followerOnlyDuration ?? this.mode.followerOnly ?? 0)
					: -1,
				slowModeDurationSeconds: slowDuration,
				isEmoteOnlyModeEnabled: settings.emoteOnly ?? this.mode.emoteOnly,
				isUniqueChatModeEnabled: settings.unique ?? this.mode.unique,
			},
		});
	}

	public async send(text: string, options?: SendOptions): Promise<boolean> {
		if (options?.pin) {
			await this.#sendPinned(text);
			return true;
		}

		if (text.startsWith("/") && !options?.raw) {
			await execute(this.channel, text.slice(1));
			return true;
		}

		try {
			return await this.#sendText(text, options?.replyTo);
		} catch (error) {
			log.error(`Failed to send message in ${this.channel.user.username}`, error);
			throw new CommandError("Your message could not be sent.");
		}
	}

	#insertRecent(messages: Message[]) {
		if (!messages.length) {
			return;
		}

		const at = this.#lastRecentAt === null ? 0 : this.#lastRecentAt + 1;

		this.messages = this.messages.toSpliced(at, 0, ...messages);
		this.#lastRecentAt = at + messages.length - 1;

		this.#trim();
	}

	#trim() {
		const limit = this.#paused ? MAX_PAUSED_MESSAGES : this.maxMessages;

		if (this.messages.length <= limit) {
			return;
		}

		const excess = this.messages.length - limit + TRIM_BATCH;
		const removed = this.messages.slice(0, excess);
		this.messages = this.messages.slice(excess);

		for (const message of removed) {
			this.#messages.delete(message.id);
		}

		if (this.#lastRecentAt !== null) {
			this.#lastRecentAt -= removed.length;

			if (this.#lastRecentAt < 0) {
				this.#lastRecentAt = null;
			}
		}
	}

	async #sendPinned(message: string) {
		const text = this.#prepare(message);

		if (text === null) {
			return;
		}

		await this.channel.client.gql(sendPinnedMessageMutation, {
			channel: this.channel.id,
			message: text,
		});

		channelEvents.emit("messageSent", this.channel);
	}

	async #sendText(message: string, replyTo?: UserMessage) {
		const text = this.#prepare(message);

		if (text === null) {
			return false;
		}

		let replyId = replyTo?.id;

		if (!replyTo) {
			// Clear the reply before sending so the UI doesn't wait on it.
			replyId = this.replyTarget?.id;
			this.replyTarget = null;
		}

		const { sent } = await this.channel.client.gql(sendMessageMutation, {
			input: {
				channelID: this.channel.id,
				replyParentMessageID: replyId,
				message: text,
				nonce: crypto.randomUUID(),
			},
		});

		if (sent?.dropReason) {
			const reason = sent.dropReason;

			log.warn(`Message dropped: ${reason}`);

			if (reason === "AUTOMOD_HELD") {
				this.notice(
					"Your message is being held for review by the moderators and has not been sent.",
				);
			} else {
				this.notice(`Your message was not sent: ${reason}`);
			}

			return false;
		}

		if (sent?.message) {
			log.info("Message sent");
			channelEvents.emit("messageSent", this.channel);
		}

		return !!sent?.message;
	}

	#prepare(message: string) {
		if (!app.user) {
			return null;
		}

		const viewer = this.channel.viewers.get(app.user.id);
		const elevated = this.channel.isMod || !!viewer?.vip;

		if (this.#checkRateLimit(elevated)) {
			this.notice("You are sending messages too quickly. Your message was not sent.");
			return null;
		}

		if (
			!elevated &&
			settings.state["chat.messages.duplicateBypass"] &&
			this.#lastSent === message
		) {
			this.#bypassNext = !this.#bypassNext;
		} else {
			this.#bypassNext = false;
		}

		this.#lastSent = message;

		if (this.#bypassNext) {
			message = `${message} \u{E0000}`;
		}

		log.info(`Sending message in ${this.channel.user.username} (${this.channel.id})`);

		return message;
	}

	#checkRateLimit(elevated: boolean) {
		const now = performance.now();

		const queue = elevated ? this.#lastMessageElevated : this.#lastMessage;
		const maxMsgCount = elevated ? 99 : 19;
		const minMsgOffset = elevated ? 100 : 1100;

		const last = queue.at(-1);

		if (last && last + minMsgOffset > now) {
			return true;
		}

		while (queue.length && queue[0] + RATE_LIMIT_WINDOW + RATE_LIMIT_GRACE < now) {
			queue.shift();
		}

		if (queue.length >= maxMsgCount) {
			return true;
		}

		queue.push(now);
		return false;
	}
}
