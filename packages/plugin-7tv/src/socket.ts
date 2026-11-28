import type { PluginLogger } from "@usehyperion/plugin";

const URL = "wss://events.7tv.io/v3";

/**
 * Assumed until the server's hello says otherwise.
 */
const DEFAULT_HEARTBEAT_INTERVAL = 25_000;

/**
 * How late a heartbeat may be before the connection counts as dead.
 */
const HEARTBEAT_GRACE = 10_000;

const INITIAL_BACKOFF = 1000;
const MAX_BACKOFF = 120_000;

const Op = {
	Dispatch: 0,
	Hello: 1,
	Heartbeat: 2,
	Reconnect: 4,
	Ack: 5,
	Error: 6,
	EndOfStream: 7,
	Resume: 34,
	Subscribe: 35,
	Unsubscribe: 36,
} as const;

interface Envelope {
	op: number;
	d?: any;
}

export type Condition = Record<string, string>;

interface Subscription {
	type: string;
	condition: Condition;
}

export interface EventSocketOptions {
	log: PluginLogger;
	onDispatch(type: string, body: unknown): void;
}

/**
 * A connection to the 7TV EventAPI that reconnects with backoff, resumes the
 * previous session to replay missed events, and keeps the server's
 * subscriptions in sync with what each channel needs.
 */
export class EventSocket {
	/**
	 * What should be subscribed to, keyed by owner and event type.
	 */
	readonly #wanted = new Map<string, Subscription>();

	/**
	 * What the server was told.
	 */
	readonly #synced = new Map<string, Subscription>();

	#socket: WebSocket | null = null;

	/**
	 * The last session that became ready. Resuming it after a drop keeps its
	 * subscriptions and replays the events missed in between.
	 */
	#sessionId: string | null = null;

	#closed = false;
	#ready = false;

	/**
	 * This connection's session, while waiting to hear whether resuming
	 * `#sessionId` worked.
	 */
	#resuming: string | null = null;

	#heartbeatTimeout = DEFAULT_HEARTBEAT_INTERVAL + HEARTBEAT_GRACE;
	#backoff = INITIAL_BACKOFF;

	#watchdog: ReturnType<typeof setTimeout> | undefined;
	#retry: ReturnType<typeof setTimeout> | undefined;

	public constructor(private readonly options: EventSocketOptions) {}

	public connect() {
		if (this.#closed || this.#socket) return;

		const socket = new WebSocket(URL);
		this.#socket = socket;

		socket.addEventListener("open", () => {
			this.#resuming = null;
			this.#expect();
		});

		socket.addEventListener("message", (event) => {
			if (typeof event.data === "string") this.#received(event.data);
		});

		socket.addEventListener("close", () => {
			if (this.#socket === socket) this.#dropped();
		});
	}

	public close() {
		this.#closed = true;
		clearTimeout(this.#retry);
		this.#disconnect();
	}

	/**
	 * Replaces the subscriptions kept for a channel.
	 */
	public setChannel(channelId: string, events: [type: string, condition: Condition][]) {
		this.#removeOwned(channelId);

		for (const [type, condition] of events) {
			this.#wanted.set(`${channelId}\n${type}`, { type, condition });
		}

		this.#sync();
	}

	public removeChannel(channelId: string) {
		this.#removeOwned(channelId);
		this.#sync();
	}

	#removeOwned(channelId: string) {
		for (const key of this.#wanted.keys()) {
			if (key.startsWith(`${channelId}\n`)) this.#wanted.delete(key);
		}
	}

	#received(text: string) {
		let envelope: Envelope;

		try {
			envelope = JSON.parse(text);
		} catch (error) {
			this.options.log.warn("Failed to parse 7TV message", error);
			return;
		}

		// Heartbeats are what the server promises, but anything it sends shows
		// the connection is alive.
		this.#expect();

		const { op, d } = envelope;

		switch (op) {
			case Op.Dispatch: {
				const body = d?.body;
				const payload =
					body && typeof body === "object" && "object" in body ? body.object : body;

				try {
					this.options.onDispatch(d?.type, payload);
				} catch (error) {
					this.options.log.error(`Failed to handle ${d?.type}`, error);
				}

				break;
			}

			case Op.Hello: {
				this.#hello(d);
				break;
			}

			case Op.Heartbeat: {
				break;
			}

			case Op.Reconnect: {
				this.options.log.warn("Server requested a reconnect");
				this.#reconnect();
				break;
			}

			case Op.Ack: {
				// Nothing is subscribed while resuming, so this acknowledges it.
				const sessionId = this.#resuming;

				if (sessionId) {
					this.#resuming = null;
					this.#resumed(sessionId, d?.data?.success === true);
				}

				break;
			}

			case Op.Error: {
				this.options.log.error(`Server returned an error: ${JSON.stringify(d)}`);

				// In place of the resume's ack, it means resuming failed.
				const sessionId = this.#resuming;

				if (sessionId) {
					this.#resuming = null;
					this.#resumed(sessionId, false);
				}

				break;
			}

			case Op.EndOfStream: {
				this.options.log.warn(`End of stream: ${JSON.stringify(d)}`);
				this.#reconnect();
				break;
			}
		}
	}

	#hello(hello: { session_id?: string; heartbeat_interval?: number } | undefined) {
		if (!hello?.session_id) {
			this.options.log.error("Malformed hello");
			this.#reconnect();

			return;
		}

		if (hello.heartbeat_interval) {
			this.#heartbeatTimeout = hello.heartbeat_interval + HEARTBEAT_GRACE;
			this.#expect();
		}

		const previous = this.#sessionId;

		if (!previous) {
			this.options.log.info(`Session ${hello.session_id} established`);

			this.#sessionId = hello.session_id;
			this.#becomeReady(false);

			return;
		}

		this.options.log.info(`Resuming session ${previous}`);

		this.#resuming = hello.session_id;
		this.#send(Op.Resume, { session_id: previous });
	}

	#resumed(sessionId: string, restored: boolean) {
		if (restored) {
			this.options.log.info(`Session ${sessionId} resumed`);
		} else {
			this.options.log.warn(`Resuming failed, resubscribing in session ${sessionId}`);
		}

		this.#sessionId = sessionId;
		this.#becomeReady(restored);
	}

	#becomeReady(restored: boolean) {
		if (!restored) this.#synced.clear();

		this.#ready = true;
		this.#backoff = INITIAL_BACKOFF;
		this.#sync();
	}

	/**
	 * Sends the subscription changes made since the last sync. Changes made
	 * while not ready are sent once the session is.
	 */
	#sync() {
		if (!this.#ready) return;

		for (const [key, subscription] of this.#synced) {
			if (!same(this.#wanted.get(key), subscription)) {
				this.#send(Op.Unsubscribe, subscription);
				this.#synced.delete(key);
			}
		}

		for (const [key, subscription] of this.#wanted) {
			if (!same(this.#synced.get(key), subscription)) {
				this.#send(Op.Subscribe, subscription);
				this.#synced.set(key, subscription);
			}
		}
	}

	#send(op: number, d: unknown) {
		if (this.#socket?.readyState === WebSocket.OPEN) {
			this.#socket.send(JSON.stringify({ op, d }));
		}
	}

	/**
	 * Restarts the countdown after which the connection counts as dead.
	 */
	#expect() {
		clearTimeout(this.#watchdog);

		this.#watchdog = setTimeout(() => {
			this.options.log.warn("Server stopped responding");
			this.#reconnect();
		}, this.#heartbeatTimeout);
	}

	#reconnect() {
		this.#disconnect();
		this.#dropped();
	}

	/**
	 * Closes the socket without waiting for the server, which may never answer
	 * on a dead connection.
	 */
	#disconnect() {
		const socket = this.#socket;
		this.#socket = null;

		clearTimeout(this.#watchdog);
		this.#ready = false;

		if (socket && socket.readyState < WebSocket.CLOSING) {
			socket.close();
		}
	}

	#dropped() {
		this.#disconnect();
		if (this.#closed) return;

		const delay = this.#backoff;
		this.#backoff = Math.min(this.#backoff * 2, MAX_BACKOFF);

		this.options.log.info(`Reconnecting in ${delay / 1000}s`);

		clearTimeout(this.#retry);
		this.#retry = setTimeout(() => this.connect(), delay);
	}
}

function same(a: Subscription | undefined, b: Subscription) {
	return a?.type === b.type && JSON.stringify(a.condition) === JSON.stringify(b.condition);
}
