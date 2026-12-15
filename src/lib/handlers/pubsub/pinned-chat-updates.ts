import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("pubsub", {
	name: "pinned-chat-updates-v1",
	async handle(data, channel) {
		if (data.type === "pin-message" || data.type === "update-message") {
			await channel.chat.fetchPinned();
		} else if (data.type === "unpin-message") {
			channel.chat.setPin(null);
		}
	},
});
