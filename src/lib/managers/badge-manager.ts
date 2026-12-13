import type { BadgeData, BadgeSet } from "@usehyperion/plugin";
import { SvelteMap } from "svelte/reactivity";

import type { TwitchClient } from "#lib/twitch/client.ts";
import type { Latest, Once } from "#lib/util/resource.ts";
import * as cache from "#lib/cache.ts";
import { globalBadgesQuery } from "#lib/graphql/twitch.ts";
import { log } from "#lib/log.ts";
import { Badge } from "#lib/models/badge.ts";
import { badgeProviders } from "#lib/plugins/registry.ts";
import { latest, once } from "#lib/util/resource.ts";

const TWITCH = "twitch";

export class BadgeManager extends SvelteMap<string, Badge> {
	/**
	 * The badges third-party providers give to each user keyed by user id.
	 */
	public readonly users = new SvelteMap<string, Badge[]>();

	/**
	 * Providers whose next load should bypass the cache.
	 */
	readonly #forced = new Set<string>();

	/**
	 * The set ids of providers that have added badges.
	 */
	readonly #providerSets = new Set<string>();

	readonly #loads = new Map<string, Once<void>>();
	readonly #requests = new Map<string, Latest>();

	public constructor(public readonly client: TwitchClient) {
		super();
	}

	/**
	 * The providers whose badges can be loaded.
	 */
	public get providers() {
		return [
			TWITCH,
			...badgeProviders
				.values()
				.filter((provider) => provider.load)
				.map((provider) => provider.setId),
		];
	}

	public override clear() {
		for (const name of this.#loads.keys()) {
			this.#reset(name);
		}

		this.#providerSets.clear();
		this.users.clear();
		super.clear();
	}

	/**
	 * Retrieves the global badges of the given providers, or every enabled one, once until cleared
	 * or a reload is forced. Cached badges are used immediately and refreshed in the background if
	 * stale. Badges from providers that are no longer registered are removed.
	 */
	public async fetch(providers?: readonly string[], force = false) {
		this.#prune();

		const names =
			providers ??
			this.providers.filter((name) => name === TWITCH || badgeProviders.get(name)?.enabled());

		await Promise.all(
			names.map(async (name) => {
				if (force) {
					this.#forced.add(name);
					this.#reset(name);
				}

				try {
					await this.#load(name)?.();
				} catch (error) {
					log.warn(`Failed to load ${name} badges`, error);
				}
			}),
		);
	}

	/**
	 * Adds or replaces one of a provider's badges.
	 */
	public setBadge(setId: string, data: BadgeData) {
		const badge = new Badge({
			setId,
			version: data.version,
			title: data.title,
			description: data.description ?? data.title,
			color: data.color,
			imageUrl: data.imageUrl,
		});

		this.set(badge.id, badge);
		this.#providerSets.add(setId);

		return badge;
	}

	/**
	 * Gives one of a provider's badges to a user if the badge is known.
	 */
	public giveVersion(setId: string, userId: string, version: string) {
		const badge = this.get(Badge.key(setId, version));

		if (badge) {
			this.give(userId, badge);
		}
	}

	/**
	 * Gives a provider badge to a user, replacing an older copy of it.
	 */
	public give(userId: string, badge: Badge) {
		const badges = this.users.get(userId) ?? [];
		const index = badges.findIndex((b) => b.id === badge.id);

		// Replace the array rather than mutating it so existing messages get
		// updated
		this.users.set(userId, index === -1 ? [...badges, badge] : badges.with(index, badge));
	}

	/**
	 * Takes a provider's badge away from a user, or all of the provider's badges if no version is
	 * given.
	 */
	public revoke(setId: string, userId: string, version?: string) {
		const badges = this.users.get(userId);

		if (!badges) {
			return;
		}

		const kept = badges.filter(
			(badge) =>
				badge.setId !== setId || (version !== undefined && badge.version !== version),
		);

		if (kept.length === badges.length) {
			return;
		}

		if (kept.length) {
			this.users.set(userId, kept);
		} else {
			this.users.delete(userId);
		}
	}

	#load(name: string) {
		const existing = this.#loads.get(name);

		if (existing) {
			return existing;
		}

		let load: Once<void>;

		if (name === TWITCH) {
			load = this.#cached(
				TWITCH,
				`badges:${TWITCH}:global`,
				async (signal) => {
					const { badges } = await this.client.gql(globalBadgesQuery, undefined, {
						signal,
					});

					return (badges ?? []).filter((data) => data != null);
				},
				(badges) => {
					for (const data of badges) {
						const badge = Badge.fromGql(data);
						this.set(badge.id, badge);
					}
				},
			);
		} else {
			const fetcher = badgeProviders.get(name)?.load;

			if (!fetcher) {
				return undefined;
			}

			load = this.#cached(
				name,
				`badges:${name}`,
				(signal) => fetcher({ signal }),
				(set) => this.#apply(name, set),
			);
		}

		this.#loads.set(name, load);

		return load;
	}

	#apply(setId: string, set: BadgeSet) {
		const badges = new Map<string, Badge>();

		for (const data of set.badges) {
			const badge = this.setBadge(setId, data);
			badges.set(badge.version, badge);
		}

		for (const [version, users] of Object.entries(set.users)) {
			const badge = badges.get(version);

			if (!badge) {
				continue;
			}

			for (const id of users) {
				this.give(id, badge);
			}
		}
	}

	/**
	 * Removes the badges of providers that have been unregistered, e.g. because their plugin was
	 * disabled.
	 */
	#prune() {
		for (const name of new Set([...this.#loads.keys(), ...this.#providerSets])) {
			if (name === TWITCH || badgeProviders.has(name)) {
				continue;
			}

			this.#reset(name);
			this.#loads.delete(name);
			this.#providerSets.delete(name);

			for (const [id, badge] of this) {
				if (badge.setId === name) {
					this.delete(id);
				}
			}

			for (const userId of this.users.keys()) {
				this.revoke(name, userId);
			}
		}
	}

	#reset(name: string) {
		this.#requests.get(name)?.abort();
		this.#loads.get(name)?.reset();
	}

	/**
	 * Loads a provider's badges from the cache if possible and applies them, reapplying newer ones
	 * once they've been revalidated.
	 */
	#cached<T>(
		name: string,
		key: string,
		fetcher: (signal: AbortSignal) => Promise<T>,
		apply: (data: T) => void,
	) {
		return once(async () => {
			const force = this.#forced.delete(name);
			const signal = this.#requests.getOrInsertComputed(name, latest).next();
			let data: T;

			try {
				data = await cache.revalidate(key, () => fetcher(signal), {
					force,
					signal,
					onRevalidate: apply,
				});
			} catch (error) {
				if (signal.aborted) {
					return;
				}
				throw error;
			}

			if (!signal.aborted) {
				apply(data);
			}
		});
	}
}
