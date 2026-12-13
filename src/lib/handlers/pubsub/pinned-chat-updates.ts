import { app } from "#lib/app.svelte.ts";

import { defineHandler } from "../helper";

export default defineHandler("pubsub", {
	name: "pinned-chat-updates-v1",
	async handle(data) {
		const channel = app.channels.get(data.target_id);

		if (!channel) {
			return;
		}

		if (data.type === "pin-message" || data.type === "update-message") {
			await channel.chat.fetchPinned();
		} else if (data.type === "unpin-message") {
			channel.chat.setPin(null);
		}
	},
});
