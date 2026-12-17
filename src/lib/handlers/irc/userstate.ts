import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("irc", {
	name: "userstate",
	handle(data, channel) {
		channel.isLeadMod = data.badges.some((badge) => badge.name === "lead_moderator");
	},
});
