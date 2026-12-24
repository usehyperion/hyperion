import type { Component } from "svelte";
import { SvelteMap } from "svelte/reactivity";

import { app } from "#lib/app.svelte.ts";
import ChannelView from "#lib/components/channel/ChannelView.svelte";
import UserCardView from "#lib/components/user/UserCardView.svelte";

import type { ViewTab } from "./tabs";

export interface ViewProps {
	tab: ViewTab;
}

export interface ViewLabel {
	title: string;
	avatarUrl?: string;
	dimmed?: boolean;
}

export interface View {
	readonly component: Component<ViewProps>;
	label: (tab: ViewTab) => ViewLabel | undefined;
}

/**
 * The registered views keyed by type.
 */
export const views = new SvelteMap<string, View>([
	["channel", { component: ChannelView, label: channelLabel }],
	["user-card", { component: UserCardView, label: userCardLabel }],
]);

function channelLabel({ id }: ViewTab) {
	const channel = app.channels.get(id);

	return (
		channel && {
			title: channel.user.displayName,
			avatarUrl: channel.user.avatarUrl,
			dimmed: !channel.stream.live,
		}
	);
}

function userCardLabel({ data }: ViewTab) {
	const user = data.params && app.twitch.users.get(data.params.user);
	return user && { title: user.displayName, avatarUrl: user.avatarUrl };
}
