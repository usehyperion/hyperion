import type { Cheermote } from "#lib/graphql/twitch.ts";
import type { Channel } from "#lib/models/channel.svelte.ts";
import type { LoadContext } from "#lib/util/load-map.ts";
import * as cache from "#lib/cache.ts";
import { cheermoteQuery } from "#lib/graphql/twitch.ts";
import { LoadMap } from "#lib/util/load-map.ts";

/**
 * The cheermotes in a channel keyed by their lowercased prefix.
 */
export class CheermoteManager extends LoadMap<string, Cheermote> {
	public constructor(public readonly channel: Channel) {
		super();
	}

	protected load(ctx: LoadContext<string, Cheermote>) {
		return cache.revalidateEntries(
			`cheermotes:${this.channel.id}`,
			ctx,
			(signal) => this.#fetch(signal),
			toEntries,
		);
	}

	async #fetch(signal: AbortSignal) {
		const { user } = await this.channel.client.gql(
			cheermoteQuery,
			{ id: this.channel.id },
			{ signal },
		);

		return (user?.cheer?.emotes ?? []).filter((cheermote) => cheermote != null);
	}
}

function toEntries(cheermotes: Cheermote[]) {
	return cheermotes.map((cheermote) => [cheermote.prefix.toLowerCase(), cheermote] as const);
}
