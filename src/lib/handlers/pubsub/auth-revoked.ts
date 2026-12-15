import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("pubsub", {
	name: "auth_revoked",
	handle(data, channel) {
		// Twitch revokes moderator topics when the user is unmodded.
		if (data.topic === "chat_moderator_actions") {
			void channel.setModerated(false);
		}
	},
});
