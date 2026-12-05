import { log } from "#lib/log.js";

export type EventMap<E> = { [K in keyof E]: unknown[] };

export type Listener<A extends unknown[]> = (...args: A) => void;

export class Emitter<E extends EventMap<E>> {
	readonly #listeners = new Map<keyof E, Set<Listener<any>>>();

	public on<K extends keyof E>(event: K, listener: Listener<E[K]>) {
		this.#listeners.getOrInsert(event, new Set()).add(listener);

		return () => this.off(event, listener);
	}

	public off<K extends keyof E>(event: K, listener: Listener<E[K]>) {
		this.#listeners.get(event)?.delete(listener);
	}

	public emit<K extends keyof E>(event: K, ...args: E[K]) {
		const listeners = this.#listeners.get(event);
		if (!listeners) return;

		// Copied so listeners that add or remove others don't change this run.
		for (const listener of Array.from(listeners)) {
			this.emitTo(event, listener, ...args);
		}
	}

	public emitTo<K extends keyof E>(event: K, listener: Listener<E[K]>, ...args: E[K]) {
		try {
			listener(...args);
		} catch (error) {
			log.error(`A ${String(event)} listener failed`, error);
		}
	}
}
