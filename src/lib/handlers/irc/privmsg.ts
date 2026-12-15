import { app } from "#lib/app.svelte.ts";
import { notifyMention } from "#lib/chat/notifications.ts";
import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";
import { mentions } from "#lib/util/index.ts";

export default defineChannelHandler("irc", {
	name: "privmsg",
	async handle(data, channel) {
		const message = await UserMessage.fromIrc(channel, data);
		channel.chat.add(message);

		// The user's own messages are the only sign of becoming a moderator,
		// since mod-only PubSub topics aren't subscribed until then.
		if (data.sender.id === app.user?.id && !data.is_recent) {
			await channel.setModerated(message.viewer.moderator);
		}

		if (data.custom_reward_id) {
			channel.chat.redemptions.attachMessage(data.custom_reward_id, data.sender.id, message);
		}

		const user = app.user;

		if (
			user &&
			!data.is_recent &&
			data.sender.id !== user.id &&
			mentions(message.text, user.username)
		) {
			void notifyMention(message);
		}
	},
});
