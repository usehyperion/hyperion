import { SvelteMap } from "svelte/reactivity";

import type { BttvBadge, FfzBadge } from "#lib/models/badge.js";
import type { TwitchClient } from "#lib/twitch/client.js";

import * as cache from "#lib/cache.js";
import { globalBadgesQuery } from "#lib/graphql/twitch.js";
import { log } from "#lib/log.js";
import { BADGE_SETS, Badge } from "#lib/models/badge.js";
import { fetchJson } from "#lib/util/http.js";
import { latest, once, type Latest, type Once } from "#lib/util/resource.js";

interface BttvUser {
	providerId: string;
	badge: BttvBadge;
}

interface FfzResponse {
	badges: FfzBadge[];
	users: Record<string, number[]>;
}

const FFZ_BOT_BADGE = 2;

export const BADGE_PROVIDERS = ["twitch", "bttv", "ffz"] as const;

export type BadgeProvider = (typeof BADGE_PROVIDERS)[number];

export class BadgeManager extends SvelteMap<string, Badge> {
	/**
	 * The badges third-party providers give to each user keyed by user id.
	 */
	public readonly users = new SvelteMap<string, Badge[]>();

	/**
	 * Providers whose next load should bypass the cache.
	 */
	readonly #forced = new Set<BadgeProvider>();

	readonly #loads: Record<BadgeProvider, Once<void>> = {
		twitch: this.#cached(
			"twitch",
			async (signal) => {
				const { badges } = await this.client.gql(globalBadgesQuery, undefined, { signal });
				return (badges ?? []).filter((data) => data != null);
			},
			(badges) => {
				for (const data of badges) {
					const badge = Badge.fromGql(data);
					this.set(badge.id, badge);
				}
			},
		),
		bttv: this.#cached(
			"bttv",
			(signal) =>
				fetchJson<BttvUser[]>("https://api.betterttv.net/3/cached/badges", { signal }),
			(users) => {
				for (const user of users) {
					const badge = this.getOrInsertComputed(
						Badge.key(BADGE_SETS.bttv, user.badge.type.toString()),
						() =>
							new Badge({
								setId: BADGE_SETS.bttv,
								version: user.badge.type.toString(),
								title: user.badge.description,
								description: user.badge.description,
								imageUrl: user.badge.svg,
							}),
					);

					this.give(user.providerId, badge);
				}
			},
		),
		ffz: this.#cached(
			"ffz",
			(signal) =>
				fetchJson<FfzResponse>("https://api.frankerfacez.com/v1/badges/ids", { signal }),
			(data) => {
				const badges = new Map<string, Badge>();

				for (const info of data.badges) {
					// Twitch already has a bot badge so we don't need the FFZ one
					if (info.id === FFZ_BOT_BADGE) continue;

					const badge = new Badge({
						setId: BADGE_SETS.ffz,
						version: info.id.toString(),
						title: info.title,
						description: info.title,
						color: info.color,
						imageUrl: info.urls["4"],
					});

					badges.set(badge.version, badge);
					this.set(badge.id, badge);
				}

				for (const [version, users] of Object.entries(data.users)) {
					const badge = badges.get(version);
					if (!badge) continue;

					for (const id of users) {
						this.give(id.toString(), badge);
					}
				}
			},
		),
	};

	readonly #requests: Record<BadgeProvider, Latest> = {
		twitch: latest(),
		bttv: latest(),
		ffz: latest(),
	};

	public constructor(public readonly client: TwitchClient) {
		super();
	}

	public override clear() {
		for (const provider of BADGE_PROVIDERS) {
			this.#reset(provider);
		}

		this.users.clear();
		super.clear();
	}

	/**
	 * Retrieves the global badges of the given providers once until cleared or
	 * a reload is forced. Cached badges are used immediately and refreshed in
	 * the background if stale.
	 */
	public async fetch(providers: readonly BadgeProvider[] = BADGE_PROVIDERS, force = false) {
		await Promise.all(
			providers.map(async (provider) => {
				if (force) {
					this.#forced.add(provider);
					this.#reset(provider);
				}

				try {
					await this.#loads[provider]();
				} catch (error) {
					log.warn(`Failed to load ${provider} badges`, error);
				}
			}),
		);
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

	#reset(provider: BadgeProvider) {
		this.#requests[provider].abort();
		this.#loads[provider].reset();
	}

	/**
	 * Loads a provider's badges from the cache if possible and applies them,
	 * reapplying newer ones once they've been revalidated.
	 */
	#cached<T>(
		provider: BadgeProvider,
		fetcher: (signal: AbortSignal) => Promise<T>,
		apply: (data: T) => void,
	) {
		return once(async () => {
			const force = this.#forced.delete(provider);
			const signal = this.#requests[provider].next();
			let data: T;

			try {
				data = await cache.revalidate(`badges:${provider}:global`, () => fetcher(signal), {
					force,
					signal,
					onRevalidate: apply,
				});
			} catch (error) {
				if (signal.aborted) return;
				throw error;
			}

			if (!signal.aborted) apply(data);
		});
	}
}
