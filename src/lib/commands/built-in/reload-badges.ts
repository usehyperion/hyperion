import { app } from "#lib/app.svelte.ts";
import { command } from "#lib/commands/define.ts";
import { CommandError } from "#lib/errors/command-error.ts";

export default command({
	name: "reload-badges",
	description:
		"Reload all badges for the channel and optionally badges from a comma-separated list of providers",
	args: [
		{
			type: "string",
			name: "providers",
			optional: true,
		},
	],
	async exec(args, channel) {
		const providers = app.badges.providers;
		const names = args.providers?.toLowerCase().split(",").filter(Boolean) ?? [];
		const unknown = names.filter((name) => name !== "all" && !providers.includes(name));

		if (unknown.length) {
			const valid = [...providers, "all"].join(", ");

			throw new CommandError(`Unknown badge provider: ${unknown.join(", ")}. Use ${valid}.`);
		}

		await Promise.all([
			channel.badges.fetch(true),
			app.badges.fetch(names.includes("all") ? providers : names, true),
		]);

		channel.chat.notice("Reloaded badges.");
	},
});
