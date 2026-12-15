import { app } from "#lib/app.svelte.ts";
import { notifyWhisper } from "#lib/chat/notifications.ts";
import { defineHandler } from "#lib/handlers/helper.ts";
import { Badge } from "#lib/models/badge.ts";
import { Whisper } from "#lib/models/whisper.svelte.ts";

export default defineHandler("pubsub", {
	name: "whispers",
	async handle(payload) {
		const user = app.user;

		if (!user) {
			return;
		}

		if (payload.type === "thread") {
			const { id, last_read } = payload.data_object;

			for (const whisper of user.whispers.values()) {
				if (whisper.id === id) {
					whisper.read(last_read);
				}
			}

			return;
		}

		if (payload.type !== "whisper_received" && payload.type !== "whisper_sent") {
			return;
		}

		const data = payload.data_object;

		const fromId = String(data.from_id);
		const incoming = fromId !== user.id;

		const otherId = incoming ? fromId : String(data.recipient.id);
		const other = await app.twitch.users.fetch(otherId);

		const whisper = user.whispers.getOrInsertComputed(
			other.id,
			() => new Whisper(app.twitch, data.thread_id, other),
		);

		const message = {
			id: data.message_id,
			createdAt: new Date(data.sent_ts * 1000),
			badges: data.tags.badges
				.map((badge) => app.badges.get(Badge.key(badge.id, badge.version)))
				.filter((badge) => badge != null),
			user: incoming ? other : user,
			text: data.body,
		};

		whisper.add(message, data.id);

		if (incoming) {
			whisper.unread++;

			void notifyWhisper(whisper, message);
		}
	},
});
