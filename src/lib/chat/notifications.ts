import { goto } from "$app/navigation";
import { resolve } from "$app/paths";
import { page } from "$app/state";

import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
import type { Whisper, WhisperMessage } from "#lib/models/whisper.svelte.ts";
import { app } from "#lib/app.svelte.ts";
import { log } from "#lib/log.ts";
import { settings } from "#lib/settings.ts";

export interface NotificationAction {
	/**
	 * Reported back in the response when the action is clicked.
	 */
	id: string;
	label: string;
}

export interface NotificationOptions {
	id?: string;
	title: string;

	/**
	 * Shown below the title on macOS and Windows.
	 */
	subtitle?: string;
	body?: string;
	actions?: NotificationAction[];

	/**
	 * Placeholder of an inline reply field.
	 */
	reply?: string;

	/**
	 * How long the notification stays up in milliseconds, `0` keeps it until dismissed. Platforms
	 * may round it or ignore it.
	 */
	timeout?: number;
}

/**
 * How the user responded to a notification. The app is brought to the front for everything but
 * `closed` and replies with text.
 */
export type NotificationResponse =
	| { type: "default" }
	| { type: "action"; id: string }
	| { type: "reply"; text: string | null }
	| { type: "closed" };

export async function notifyWhisper(whisper: Whisper, message: WhisperMessage) {
	if (!settings.state["notifications.whispers"]) {
		return;
	}

	const { sender } = whisper;

	const viewing =
		document.hasFocus() &&
		page.route.id === "/(main)/whispers/[id]" &&
		page.params.id === sender.id;

	if (viewing) {
		return;
	}

	const response = await app.notify({
		id: `whisper:${sender.id}`,
		title: sender.displayName,
		body: settings.state["notifications.preview"] ? message.text : "Sent you a whisper",
		actions: [{ id: "view", label: "View" }],
		reply: `Reply to ${sender.displayName}`,
	});

	if (response?.type === "reply" && response.text) {
		try {
			await whisper.send(response.text);
		} catch (error) {
			log.error("Failed to send whisper reply", error);

			void app.notify({
				title: "Whisper not sent",
				body: `Your reply to ${sender.displayName} could not be sent.`,
			});

			return;
		}

		await whisper.markRead().catch(log.swallow("Failed to mark whisper as read"));
		return;
	}

	if (response && response.type !== "closed") {
		await goto(resolve("/(main)/whispers/[id]", { id: sender.id }));
	}
}

export async function notifyMention(message: UserMessage) {
	if (!settings.state["notifications.mentions"]) {
		return;
	}

	const { channel, author } = message;

	// The split view keeps its focused channel on other pages, where the chat
	// isn't visible.
	const viewing = document.hasFocus() && page.route.id === "/(main)" && app.focused === channel;

	if (viewing) {
		return;
	}

	const response = await app.notify({
		id: `mention:${channel.id}`,
		title: `${author.displayName} (in @${channel.user.displayName})`,
		body: settings.state["notifications.preview"] ? message.text : "Mentioned you",
		reply: `Reply to ${author.displayName}`,
	});

	if (response?.type === "reply" && response.text) {
		let sent = false;

		try {
			sent = await channel.chat.send(response.text, { replyTo: message });
		} catch (error) {
			log.error("Failed to send mention reply", error);
		}

		if (!sent) {
			void app.notify({
				title: "Reply not sent",
				body: `Your reply in ${channel.user.displayName} could not be sent.`,
			});
		}

		return;
	}

	if (!response || response.type === "closed") {
		return;
	}

	await app.open(channel);

	// Without an inline reply field, pick the reply in the chat input instead.
	if (response.type === "reply") {
		channel.chat.replyTarget = message;
	}
}
