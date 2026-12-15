import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { Poll } from "#lib/models/poll.svelte.ts";

export default defineChannelHandler("pubsub", {
	name: "polls",
	async handle(data, channel) {
		const { poll } = data.data;

		if (channel.poll?.id === poll.poll_id) {
			channel.poll.update(poll);
			return;
		}

		const creator = poll.created_by
			? await channel.client.users.fetch(poll.created_by).catch(() => null)
			: null;

		channel.setPoll(new Poll(channel, creator, poll));
	},
});
