import StreamStatus from "#lib/components/message/events/StreamStatus.svelte";
import { defineChannelHandler } from "#lib/handlers/helper.ts";
import { log } from "#lib/log.ts";

export default defineChannelHandler("pubsub", {
	name: "video-playback-by-id",
	async handle(data, channel) {
		switch (data.type) {
			case "stream-up": {
				// The stream is live either way, so the details are optional.
				await channel
					.fetchStream()
					.catch(log.swallow(`Failed to fetch ${channel.user.username}'s stream`));

				channel.chat.event(StreamStatus, { channel, online: true });

				return;
			}

			case "viewcount": {
				channel.stream.viewers = data.viewers ?? channel.stream.viewers;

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
