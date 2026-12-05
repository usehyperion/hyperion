import { fmt, log, magenta } from "#lib/log.js";

import { defineHandler } from "../helper";

export default defineHandler("irc", {
	name: "part",
	handle(data) {
		log.info(fmt`Left ${magenta(data.channel_login)}`);
	},
});
