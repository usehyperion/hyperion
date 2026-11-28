import type { Channel } from "#lib/models/channel.svelte.js";
import type { EmoteProvider } from "#lib/plugins/registry.js";

import { log } from "#lib/log.js";
import { emoteProviders } from "#lib/plugins/registry.js";
import { fetchActiveSet, SEVENTV } from "#lib/providers/seventv.js";

import { BaseEmoteManager, type ScopedSource } from "./base-emote-manager";

/**
 * The emotes of a channel from each provider. Channels without an account on a
 * provider have no emotes from it.
 */
export class ChannelEmoteManager extends BaseEmoteManager {
	public constructor(public readonly channel: Channel) {
		super();
	}

	protected get cacheId() {
		return this.channel.id;
	}

	public override async fetch(force = false) {
		const loading7tv =
			emoteProviders.get(SEVENTV)?.enabled() && (force || !this.isLoaded(SEVENTV));

		await Promise.all([
			super.fetch(force),
			// Loading 7TV emotes already resolves the channel's 7TV user, so
			// only look it up separately when they aren't being loaded.
			loading7tv ? null : this.#syncActiveSet(),
		]);
	}

	protected source(provider: EmoteProvider): ScopedSource | undefined {
		const { channel } = provider;
		return channel && ((ctx) => channel(this.channel, ctx));
	}

	// TODO: Move into the 7TV plugin as a channel join hook.
	async #syncActiveSet() {
		try {
			const previous = this.channel.emoteSetId;
			const set = await fetchActiveSet(this.channel, false);

			if (this.isLoaded(SEVENTV) && (set?.id ?? null) !== previous) {
				await this.load(SEVENTV);
			}
		} catch (error) {
			// The channel still works without knowing its 7TV user.
			log.warn(`Failed to sync the 7TV emote set of ${this.channel.id}`, error);
		}
	}
}
