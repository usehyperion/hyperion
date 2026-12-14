import StreamStatus from "#lib/components/message/events/StreamStatus.svelte";

import { defineChannelHandler } from "../helper";

export default defineChannelHandler("pubsub", {
	name: "video-playback-by-id",
	async handle(data, channel) {
		switch (data.type) {
			case "stream-up": {
				await channel.fetchStream();
				channel.chat.event(StreamStatus, { channel, online: true });

				return;
			}

			case "stream-down": {
				channel.stream.end();
				channel.chat.setPin(null);
				channel.chat.event(StreamStatus, { channel, online: false });

				return;
			}
		}
	},
});
