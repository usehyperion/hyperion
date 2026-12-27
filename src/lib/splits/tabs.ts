import type { Channel } from "#lib/models/channel.svelte.ts";

import type { Tab } from "./types";

/**
 * A tab that shows the channel with the same id.
 */
export type ChannelTab = Tab<unknown>;

export function channelTab(channel: Channel): ChannelTab {
	return {
		id: channel.id,
		data: null,
		ephemeral: channel.ephemeral,
	};
}
