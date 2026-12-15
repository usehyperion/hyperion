import { command } from "#lib/commands/define.ts";
import { CommandError } from "#lib/errors/command-error.ts";
import { dialogs, openDialog } from "#lib/shell/dialog.ts";

export default command({
	name: "prediction",
	description: "Create a prediction for the channel",
	permission: "mod",
	exec(_, channel) {
		if (channel.prediction?.open) {
			throw new CommandError("A prediction is already active.");
		}

		openDialog(dialogs.prediction(channel.id));
	},
});
