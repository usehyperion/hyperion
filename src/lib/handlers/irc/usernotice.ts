import { app } from "#lib/app.svelte.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";

import { defineHandler } from "../helper";

export default defineHandler("irc", {
	name: "usernotice",
	async handle(data) {
		const channel = app.channels.get(data.channel_id);

		if (!channel) {
			return;
		}

		const message = await UserMessage.fromIrc(channel, data);

		if (message.event?.type === "raid" && !data.is_recent && channel.stream.live) {
			channel.stream.viewers += message.event.viewer_count;
		}

		channel.chat.add(message);
	},
});
