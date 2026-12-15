import { command } from "#lib/commands/define.ts";
import { CommandError } from "#lib/errors/command-error.ts";
import { dialogs, openDialog } from "#lib/shell/dialog.ts";

export default command({
	name: "poll",
	description: "Create a poll for the channel",
	permission: "mod",
	exec(_, channel) {
		if (channel.poll?.active) {
			throw new CommandError("A poll is already active.");
		}

		openDialog(dialogs.poll(channel.id));
	},
});
