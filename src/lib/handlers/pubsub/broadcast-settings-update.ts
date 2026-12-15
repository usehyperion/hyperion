import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { log } from "#lib/log.ts";

export default defineChannelHandler("pubsub", {
	name: "broadcast-settings-update",
	async handle(data, channel) {
		const titleChanged = data.old_status !== data.status;
		const gameChanged = data.old_game_id !== data.game_id;

		if (!titleChanged && !gameChanged) {
			return;
		}

		if (titleChanged) {
			channel.chat.notice(`The stream title has been updated to "${data.status}"`);
		}

		if (gameChanged) {
			channel.chat.notice(`The stream game has been updated to "${data.game}"`);
		}

		channel.stream.title = data.status;
		channel.stream.game = data.game ? { slug: "", name: data.game } : null;

		// Update any data that the event doesn't send
		await channel
			.fetchStream()
			.catch(log.swallow(`Failed to refresh the stream of ${channel.id}`, "warn"));
	},
});
