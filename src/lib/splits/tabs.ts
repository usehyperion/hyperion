import type { Channel } from "#lib/models/channel.svelte.ts";
import type { User } from "#lib/models/user.svelte.ts";

import type { Tab } from "./types";

/**
 * What a tab in the app shows. The view is looked up by its type when the tab is rendered.
 */
export interface ViewData {
	type: string;
	params?: Record<string, string>;
}

export type ViewTab = Tab<ViewData>;

export function channelTab(channel: Channel): ViewTab {
	return {
		id: channel.id,
		data: {
			type: "channel",
		},
		ephemeral: channel.ephemeral,
	};
}

export function userCardTab(user: User, channel: Channel): ViewTab {
	return {
		id: `user-card:${user.id}:${channel.id}`,
		data: {
			type: "user-card",
			params: {
				user: user.id,
				channel: channel.id,
			},
		},
		ephemeral: true,
	};
}
