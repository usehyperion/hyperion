import { app } from "#lib/app.svelte.ts";
import { command } from "#lib/commands/define.ts";

export default command({
	name: "leave",
	description: "Leave the current channel",
	async exec(_, channel) {
		await app.leave(channel);
	},
});
