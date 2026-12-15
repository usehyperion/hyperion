import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { Prediction } from "#lib/models/prediction.svelte.ts";

export default defineChannelHandler("pubsub", {
	name: "predictions-channel-v1",
	async handle(data, channel) {
		const { event } = data.data;

		if (data.type === "event-updated" && channel.prediction?.id === event.id) {
			channel.prediction.update(event);
			return;
		}

		const creator =
			event.created_by.type === "USER"
				? await channel.client.users.fetch(event.created_by.user_id!)
				: null;

		channel.setPrediction(new Prediction(channel, creator, event));
	},
});
