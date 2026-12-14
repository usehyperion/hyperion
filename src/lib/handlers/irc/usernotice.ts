import { UserMessage } from "#lib/models/message/user-message.svelte.ts";

import { defineChannelHandler } from "../helper";

export default defineChannelHandler("irc", {
	name: "usernotice",
	async handle(data, channel) {
		const message = await UserMessage.fromIrc(channel, data);
		channel.chat.add(message);
	},
});
