import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("pubsub", {
	name: "user-moderation-notifications",
	handle(payload, channel) {
		const { status } = payload.data;

		// Sending already reported that the message is held.
		if (status === "PENDING") {
			return;
		}

		channel.chat.notice(`A moderator ${status.toLowerCase()} your message.`);
	},
});
