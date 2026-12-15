import { app } from "#lib/app.svelte.ts";
import Join from "#lib/components/message/events/Join.svelte";
import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { log } from "#lib/log.ts";
import { channelEvents } from "#lib/plugins/registry.ts";

export default defineChannelHandler("irc", {
	name: "join",
	async handle(data, channel) {
		// Twitch only sends the user's own joins, since membership isn't
		// requested.
		if (data.user_login !== app.user?.username) {
			return;
		}

		channelEvents.emit("join", channel);
		channel.chat.event(Join, { channel });

		log.info(`Joined ${channel.user.displayName}`);
	},
});
