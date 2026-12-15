import UnbanRequest from "#lib/components/message/events/UnbanRequest.svelte";
import { defineChannelHandler } from "#lib/handlers/helper.ts";

export default defineChannelHandler("pubsub", {
	name: "channel-unban-requests",
	async handle(payload, channel) {
		const viewer = await channel.viewers.fetch(payload.data.requester_id);

		if (payload.type === "create_unban_request") {
			channel.chat.event(UnbanRequest, { request: payload.data, viewer });
			return;
		}

		const { resolver_id } = payload.data;

		// Requests resolve without a moderator when the viewer is unbanned
		const moderator = resolver_id ? await channel.viewers.fetch(resolver_id) : undefined;

		channel.chat.event(UnbanRequest, { request: payload.data, viewer, moderator });
	},
});
