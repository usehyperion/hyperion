import type { Channel } from "#lib/models/channel.svelte.js";
import type { EmoteProvider } from "#lib/plugins/registry.js";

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

	protected source(provider: EmoteProvider): ScopedSource | undefined {
		const { channel } = provider;
		return channel && ((ctx) => channel(this.channel, ctx));
	}
}
