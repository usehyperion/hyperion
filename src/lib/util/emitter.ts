import { log } from "#lib/log.js";

type Listener<A extends unknown[]> = (...args: A) => void;

export class Emitter<E extends { [K in keyof E]: unknown[] }> {
	readonly #listeners = new Map<keyof E, Set<Listener<any>>>();

	/**
	 * Adds a listener and returns a function that removes it.
	 */
	public on<K extends keyof E>(event: K, listener: Listener<E[K]>) {
		const listeners = this.#listeners.getOrInsert(event, new Set());
		listeners.add(listener);

		return () => void listeners.delete(listener);
	}

	public emit<K extends keyof E>(event: K, ...args: E[K]) {
		// Copied so listeners that add or remove others don't change this run.
		for (const listener of Array.from(this.#listeners.get(event) ?? [])) {
			this.emitTo(event, listener, ...args);
		}
	}

	/**
	 * Calls one listener, logging rather than throwing if it fails.
	 */
	public emitTo<K extends keyof E>(event: K, listener: Listener<E[K]>, ...args: E[K]) {
		try {
			listener(...args);
		} catch (error) {
			log.error(`A ${String(event)} listener failed`, error);
		}
	}
}
