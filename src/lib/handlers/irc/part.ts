import { log } from "#lib/log.ts";

import { defineHandler } from "../helper";

export default defineHandler("irc", {
	name: "part",
	handle(data) {
		log.info(`Left ${data.channel_login}`);
	},
});
