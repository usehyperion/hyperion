import type { EmoteProvider } from "#lib/plugins/registry.js";

import { BaseEmoteManager, type ScopedSource } from "./base-emote-manager";

/**
 * The global emotes of each provider.
 */
export class EmoteManager extends BaseEmoteManager {
	protected readonly cacheId = "global";

	protected source(provider: EmoteProvider): ScopedSource | undefined {
		const { global } = provider;
		return global && ((ctx) => global(null, ctx));
	}
}
