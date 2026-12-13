import type { EmoteData, EmoteLoadContext } from "@usehyperion/plugin";
import { SvelteMap } from "svelte/reactivity";

import type { Emote } from "#lib/emotes.ts";
import type { EmoteProvider } from "#lib/plugins/registry.ts";
import type { Latest } from "#lib/util/resource.ts";
import * as cache from "#lib/cache.ts";
import { fromProvider } from "#lib/emotes.ts";
import { log } from "#lib/log.ts";
import { emoteProviders } from "#lib/plugins/registry.ts";
import { latest } from "#lib/util/resource.ts";

type EmoteSource = (
	provider: EmoteProvider,
) => ((ctx: EmoteLoadContext) => Promise<EmoteData[]>) | undefined;

/**
 * Emotes from the registered providers keyed by their name, either the global ones or those of a
 * channel.
 */
export class EmoteManager extends SvelteMap<string, Emote> {
	readonly #loaded = new Set<string>();
	readonly #requests = new Map<string, Latest>();
	readonly #cacheId: string;
	readonly #source: EmoteSource;

	public constructor(cacheId: string, source: EmoteSource) {
		super();
		this.#cacheId = cacheId;
		this.#source = source;
	}

	/**
	 * Removes all emotes from the specified provider or all emotes if no provider is given.
	 */
	public override clear(provider?: string) {
		if (provider) {
			this.#requests.get(provider)?.abort();
			this.#loaded.delete(provider);

			for (const emote of this.values()) {
				if (emote.provider === provider) {
					this.delete(emote.displayName);
				}
			}
		} else {
			for (const request of this.#requests.values()) {
				request.abort();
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
		this.set(emote.displayName, fromProvider(emote, provider));
	}

	/**
	 * Removes the provider's emote with the given name, leaving other providers' emotes with that
	 * name alone.
	 */
	public deleteFrom(provider: string, name: string) {
		if (this.getFrom(provider, name)) {
			this.delete(name);
		}
	}

	/**
	 * Replaces the emotes from the specified provider, reusing cached ones unless `force` is set.
	 */
	public async load(name: string, force = false) {
		const provider = emoteProviders.get(name);
		const source = provider && this.#source(provider);

		if (!source) {
			return;
		}

		const signal = this.#requests.getOrInsertComputed(name, latest).next();

		// Applies emotes unless the provider has been cleared or loaded again
		// since, e.g. by a reload or a 7TV set change.
		const update = (emotes: EmoteData[]) => {
			if (signal.aborted) {
				return false;
			}

			this.#replace(name, emotes);
			return true;
		};

		const ctx: EmoteLoadContext = { signal, force, update };

		let emotes: EmoteData[];

		try {
			if (provider.fresh === false) {
				emotes = await source(ctx);
			} else {
				emotes = await cache.revalidate(
					`emotes:${name.toLowerCase()}:${this.#cacheId}`,
					() => source(ctx),
					{
						fresh: provider.fresh,
						force,
						signal,
						onRevalidate: update,
					},
				);
			}
		} catch (error) {
			if (signal.aborted) {
				return;
			}
			throw error;
		}

		if (update(emotes)) {
			this.#loaded.add(name);
		}
	}

	/**
	 * Loads the emotes from the enabled providers that haven't been loaded yet and removes the
	 * emotes from disabled and unregistered ones.
	 */
	public async fetch(force = false) {
		if (force) {
			this.clear();
		}

		for (const name of this.#requests.keys()) {
			if (!emoteProviders.has(name)) {
				this.clear(name);
				this.#requests.delete(name);
			}
		}

		await Promise.all(
			emoteProviders.values().map(async (provider) => {
				if (!provider.enabled() || !this.#source(provider)) {
					this.clear(provider.name);
					return;
				}

				if (this.#loaded.has(provider.name)) {
					return;
				}

				try {
					await this.load(provider.name, force);
				} catch (error) {
					log.warn(`Failed to load ${provider.name} emotes`, error);
				}
			}),
		);
	}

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
				this.set(name, fromProvider(emote, provider));
			}
		}
	}
}
