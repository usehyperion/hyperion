import { invoke } from "@tauri-apps/api/core";

import { cyan, dim, fmt, green, log, yellow } from "#lib/log.js";

import { DAY, HOUR } from "./util/time.js";

const VERSION = 1;

export const DEFAULT_TTL = 30 * DAY;

interface Entry<T> {
	data: T;
	fetchedAt: number;
}

export interface RevalidateOptions<T> {
	/**
	 * Seconds after a fetch during which the cached data is used without
	 * revalidating. Defaults to one hour.
	 */
	fresh?: number;

	/**
	 * Seconds until the entry is evicted if it isn't refetched. Defaults to 30
	 * days.
	 */
	ttl?: number;

	/**
	 * Whether to bypass the cache and fetch directly.
	 */
	force?: boolean;

	/**
	 * Cancels the fetch.
	 */
	signal?: AbortSignal;

	/**
	 * Called with the refetched data after stale data was returned.
	 */
	onRevalidate: (data: T) => void;
}

/**
 * Returns cached data immediately and refetches it in the background once it's
 * older than `fresh` seconds.
 */
export async function revalidate<T>(
	key: string,
	fetcher: (signal?: AbortSignal) => Promise<T>,
	options: RevalidateOptions<T>,
) {
	options.fresh ??= HOUR;
	options.ttl ??= DEFAULT_TTL;

	const entry = options.force ? null : await getEntry<T>(key);
	const age = entry ? Math.round((Date.now() - entry.fetchedAt) / 1000) : 0;

	if (entry && age < options.fresh) {
		log.debug(fmt`Cache ${green("hit")} for ${cyan(key)} ${dim(`(${age}s old)`)}`);
		return entry.data;
	}

	const { signal } = options;

	const pending = fetcher(signal).then((data) => {
		// Not awaited since the data doesn't depend on being written.
		set(key, { data, fetchedAt: Date.now() } satisfies Entry<T>, options.ttl);
		return data;
	});

	if (!entry) {
		log.debug(fmt`Cache ${yellow("miss")} for ${cyan(key)}`);
		return pending;
	}

	log.debug(fmt`Cache ${yellow("stale")} for ${cyan(key)} ${dim(`(${age}s old)`)}, revalidating`);

	pending
		.then((data) => {
			if (!signal?.aborted) {
				options.onRevalidate(data);
			}
		})
		.catch((error) => {
			if (!signal?.aborted) {
				log.warn(fmt`Failed to revalidate ${cyan(key)}`, error);
			}
		});

	return entry.data;
}

function versioned(key: string) {
	return `v${VERSION}:${key}`;
}

async function getEntry<T>(key: string) {
	const entry = await get<Entry<T>>(key);

	// Entries written in an older format are treated as missing.
	return entry && typeof entry.fetchedAt === "number" && "data" in entry ? entry : null;
}

export async function get<T>(key: string) {
	try {
		return await invoke<T | null>("cache_get", { key: versioned(key) });
	} catch (error) {
		// A broken entry shouldn't prevent loading from the network.
		log.warn(fmt`Failed to read ${cyan(key)} from the cache`, error);
		return null;
	}
}

export async function set(key: string, value: unknown, ttl = DEFAULT_TTL) {
	try {
		await invoke("cache_set", { key: versioned(key), value, ttl });
	} catch (error) {
		log.warn(fmt`Failed to write ${cyan(key)} to the cache`, error);
	}
}

export async function remove(key: string) {
	await invoke("cache_remove", { key: versioned(key) });
}

export async function clear() {
	await invoke("cache_clear");
}

/**
 * Returns the size of all cached entries in bytes.
 */
export async function size() {
	return invoke<number>("cache_size");
}
