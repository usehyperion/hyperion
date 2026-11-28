import type { EmoteData } from "@usehyperion/plugin";
import { SvelteMap } from "svelte/reactivity";

import type { Emote } from "#lib/emotes.js";
import type { EmoteProvider, EmoteSourceContext } from "#lib/plugins/registry.js";

import * as cache from "#lib/cache.js";
import { log } from "#lib/log.js";
import { emoteProviders } from "#lib/plugins/registry.js";
import { latest, type Latest } from "#lib/util/resource.js";

export type ScopedSource = (ctx: EmoteSourceContext) => Promise<EmoteData[]>;

/**
 * Emotes from the registered providers keyed by the name they're typed as.
 */
export abstract class BaseEmoteManager extends SvelteMap<string, Emote> {
	/**
	 * Identifies this manager's entries in the cache.
	 */
	protected abstract readonly cacheId: string;

	readonly #loaded = new Set<string>();
	readonly #requests = new Map<string, Latest>();

	/**
	 * The provider's loader for this manager's emotes, if it has one.
	 */
	protected abstract source(provider: EmoteProvider): ScopedSource | undefined;

	/**
	 * Removes all emotes from the specified provider or all emotes if no
	 * provider is given.
	 */
	public override clear(provider?: string) {
		if (provider) {
			this.#abort(provider);
			this.#loaded.delete(provider);

			for (const emote of this.values()) {
				if (emote.provider === provider) {
					this.delete(emote.displayName);
				}
			}
		} else {
			for (const name of this.#requests.keys()) {
				this.#abort(name);
			}

			this.#loaded.clear();
			super.clear();
		}
	}

	public isLoaded(provider: string) {
		return this.#loaded.has(provider);
	}

	/**
	 * The provider's emote with the given name, if it has one.
	 */
	public getFrom(provider: string, name: string) {
		const emote = this.get(name);
		return emote?.provider === provider ? emote : undefined;
	}

	/**
	 * Adds or replaces an emote from the provider, e.g. after a live update.
	 */
	public setFrom(provider: string, emote: EmoteData) {
		this.set(emote.displayName, { ...emote, provider });
	}

	/**
	 * Removes the provider's emote with the given name, leaving other
	 * providers' emotes with that name alone.
	 */
	public deleteFrom(provider: string, name: string) {
		if (this.getFrom(provider, name)) {
			this.delete(name);
		}
	}

	/**
	 * Replaces the emotes from the specified provider, reusing cached ones
	 * unless `force` is set.
	 */
	public async load(name: string, force = false) {
		const provider = emoteProviders.get(name);
		const source = provider && this.source(provider);

		if (!source) return;

		const signal = this.#request(name).next();

		// Applies emotes unless the provider has been cleared or loaded again
		// since, e.g. by a reload or a 7TV set change.
		const update = (emotes: EmoteData[]) => {
			if (signal.aborted) {
				return false;
			}

			this.#replace(name, emotes);
			return true;
		};

		const key = `emotes:${name.toLowerCase()}:${this.cacheId}`;
		const ctx: EmoteSourceContext = { signal, force, key, update };

		let emotes: EmoteData[];

		try {
			emotes =
				provider.cache === false
					? await source(ctx)
					: await cache.revalidate(key, () => source(ctx), {
							fresh: provider.cache.fresh,
							force,
							signal,
							onRevalidate: update,
						});
		} catch (error) {
			if (signal.aborted) return;
			throw error;
		}

		if (update(emotes)) {
			this.#loaded.add(name);
		}
	}

	/**
	 * Loads the emotes from the enabled providers that haven't been loaded yet
	 * and removes the emotes from disabled and unregistered ones.
	 */
	public async fetch(force = false) {
		if (force) this.clear();

		for (const name of this.#requests.keys()) {
			if (!emoteProviders.has(name)) {
				this.clear(name);
				this.#requests.delete(name);
			}
		}

		await Promise.all(
			emoteProviders.values().map(async (provider) => {
				if (!provider.enabled() || !this.source(provider)) {
					this.clear(provider.name);
					return;
				}

				if (this.#loaded.has(provider.name)) return;

				try {
					await this.load(provider.name, force);
				} catch (error) {
					log.warn(`Failed to load ${provider.name} emotes`, error);
				}
			}),
		);
	}

	#abort(provider: string) {
		this.#requests.get(provider)?.abort();
	}

	#request(provider: string) {
		return this.#requests.getOrInsertComputed(provider, latest);
	}

	/**
	 * Replaces the emotes from the specified provider, only touching the
	 * entries that changed.
	 */
	#replace(provider: string, emotes: EmoteData[]) {
		const next = new Map(emotes.map((emote) => [emote.displayName, emote]));

		for (const [name, emote] of this) {
			if (emote.provider === provider && !next.has(name)) {
				this.delete(name);
			}
		}

		for (const [name, emote] of next) {
			const current = this.get(name);

			if (current?.id !== emote.id || current.provider !== provider) {
				this.set(name, { ...emote, provider });
			}
		}
	}
}
