import type { Badge as ApiBadge } from "#lib/graphql/twitch.ts";
import type { Channel } from "#lib/models/channel.svelte.ts";
import type { LoadContext } from "#lib/util/load-map.ts";
import * as cache from "#lib/cache.ts";
import { channelBadgesQuery } from "#lib/graphql/twitch.ts";
import { Badge } from "#lib/models/badge.ts";
import { LoadMap } from "#lib/util/load-map.ts";

export class ChannelBadgeManager extends LoadMap<string, Badge> {
	public constructor(public readonly channel: Channel) {
		super();
	}

	protected load(ctx: LoadContext<string, Badge>) {
		return cache.revalidateEntries(
			`badges:${this.channel.id}`,
			ctx,
			(signal) => this.#fetch(signal),
			toEntries,
		);
	}

	async #fetch(signal: AbortSignal) {
		const { user } = await this.channel.client.gql(
			channelBadgesQuery,
			{ id: this.channel.id },
			{ signal },
		);

		return (user?.broadcastBadges ?? []).filter((data) => data != null);
	}
}

function toEntries(badges: ApiBadge[]) {
	return badges.map((data) => {
		const badge = Badge.fromGql(data);
		return [badge.id, badge] as const;
	});
}
