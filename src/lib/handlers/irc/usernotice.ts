import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { UserMessage } from "#lib/models/message/user-message.svelte.ts";

export default defineChannelHandler("irc", {
	name: "usernotice",
	async handle(data, channel) {
		const message = await UserMessage.fromIrc(channel, data);
		channel.chat.add(message);
	},
});
