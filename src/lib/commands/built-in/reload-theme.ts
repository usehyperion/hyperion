import { command } from "#lib/commands/define.ts";
import { loadThemes } from "#lib/shell/themes.ts";

export default command({
	name: "reload-theme",
	description: "Reload the current custom theme to apply any changes.",
	async exec(_, channel) {
		await loadThemes();

		channel.chat.notice("Reloaded theme.");
	},
});
