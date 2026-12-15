import { defineHandler } from "#lib/handlers/helper.ts";
import { log } from "#lib/log.ts";

export default defineHandler("irc", {
	name: "part",
	handle(data) {
		log.info(`Left ${data.channel_login}`);
	},
});
