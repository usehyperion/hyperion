import type { PluginLogger } from "@usehyperion/plugin";

import type { Dispatch } from "./types";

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
	Reconnect: 4,
	Ack: 5,
	Error: 6,
	EndOfStream: 7,
	Resume: 34,
	Subscribe: 35,
	Unsubscribe: 36,
} as const;

type ServerMessage =
	| { op: typeof Op.Dispatch; d: Dispatch }
	| { op: typeof Op.Hello; d: { session_id?: string; heartbeat_interval?: number } }
	| { op: typeof Op.Ack; d: { data?: { success?: boolean } } }
	| { op: typeof Op.Reconnect | typeof Op.Error | typeof Op.EndOfStream; d?: unknown };

export type Condition = Record<string, string>;

export interface Subscription {
	type: string;
	condition: Condition;
}

export interface EventSocketOptions {
	log: PluginLogger;
	onDispatch(dispatch: Dispatch): void;
}

/**
 * A connection to the 7TV EventAPI that reconnects with backoff, resumes the previous session to
 * replay missed events, and keeps the server's subscriptions in sync with what each channel needs.
 */
export class EventSocket {
	/**
	 * What each channel needs subscribed, keyed by channel id.
	 */
	readonly #wanted = new Map<string, Subscription[]>();

	/**
	 * What the server was told, keyed by the serialized subscription.
	 */
	readonly #synced = new Map<string, Subscription>();
	readonly #options: EventSocketOptions;

	#socket: WebSocket | null = null;

	/**
	 * The last session that became ready. Resuming it after a drop keeps its subscriptions and
	 * replays the events missed in between.
	 */
	#sessionId: string | null = null;
	#closed = false;
	#ready = false;

	/**
	 * This connection's session, while waiting to hear whether resuming `#sessionId` worked.
	 */
	#resuming: string | null = null;
	#heartbeatTimeout = DEFAULT_HEARTBEAT_INTERVAL + HEARTBEAT_GRACE;

	#backoff = INITIAL_BACKOFF;
	#watchdog: ReturnType<typeof setTimeout> | undefined;

	#retry: ReturnType<typeof setTimeout> | undefined;

	public constructor(options: EventSocketOptions) {
		this.#options = options;
	}

	public connect() {
		if (this.#closed || this.#socket) {
			return;
		}

		const socket = new WebSocket(URL);
		this.#socket = socket;

		socket.addEventListener("open", () => {
			this.#resuming = null;
			this.#expect();
		});

		socket.addEventListener("message", (event) => {
			if (typeof event.data === "string") {
				this.#received(event.data);
			}
		});

		socket.addEventListener("close", () => {
			if (this.#socket === socket) {
				this.#reconnect();
			}
		});
	}

	public close() {
		this.#closed = true;
		clearTimeout(this.#retry);
		this.#disconnect();
	}

	/**
	 * Replaces the subscriptions kept for a channel. Pass none to remove them.
	 */
	public subscribe(channelId: string, subscriptions: Subscription[]) {
		if (subscriptions.length) {
			this.#wanted.set(channelId, subscriptions);
		} else {
			this.#wanted.delete(channelId);
		}

		this.#sync();
	}

	#received(text: string) {
		let message: ServerMessage;

		try {
			message = JSON.parse(text);
		} catch (error) {
			this.#options.log.warn("Failed to parse 7TV message", error);
			return;
		}

		// Heartbeats are what the server promises, but anything it sends shows
		// the connection is alive.
		this.#expect();

		switch (message.op) {
			case Op.Dispatch: {
				this.#options.onDispatch(message.d);
				break;
			}

			case Op.Hello: {
				this.#hello(message.d);
				break;
			}

			case Op.Ack: {
				// Nothing is subscribed while resuming, so this acknowledges it.
				this.#settleResume(message.d.data?.success === true);
				break;
			}

			case Op.Error: {
				this.#options.log.error(`Server returned an error: ${JSON.stringify(message.d)}`);

				// In place of the resume's ack, it means resuming failed.
				this.#settleResume(false);
				break;
			}

			case Op.Reconnect:
			case Op.EndOfStream: {
				this.#options.log.warn(`Server asked to reconnect: ${JSON.stringify(message)}`);
				this.#reconnect();

				break;
			}
		}
	}

	#hello(hello: { session_id?: string; heartbeat_interval?: number }) {
		if (!hello.session_id) {
			this.#options.log.error("Malformed hello");
			this.#reconnect();

			return;
		}

		if (hello.heartbeat_interval) {
			this.#heartbeatTimeout = hello.heartbeat_interval + HEARTBEAT_GRACE;
			this.#expect();
		}

		if (this.#sessionId) {
			this.#options.log.info(`Resuming session ${this.#sessionId}`);

			this.#resuming = hello.session_id;
			this.#send(Op.Resume, { session_id: this.#sessionId });
		} else {
			this.#options.log.info(`Session ${hello.session_id} established`);
			this.#start(hello.session_id, false);
		}
	}

	#settleResume(restored: boolean) {
		const sessionId = this.#resuming;

		if (!sessionId) {
			return;
		}

		this.#resuming = null;

		if (restored) {
			this.#options.log.info(`Session ${sessionId} resumed`);
		} else {
			this.#options.log.warn(`Resuming failed, resubscribing in session ${sessionId}`);
		}

		this.#start(sessionId, restored);
	}

	#start(sessionId: string, restored: boolean) {
		if (!restored) {
			this.#synced.clear();
		}

		this.#sessionId = sessionId;
		this.#ready = true;
		this.#backoff = INITIAL_BACKOFF;
		this.#sync();
	}

	/**
	 * Sends the subscription changes made since the last sync. Changes made while not ready are
	 * sent once the session is.
	 */
	#sync() {
		if (!this.#ready) {
			return;
		}

		const wanted = new Map(
			this.#wanted
				.values()
				.flatMap((subscriptions) => subscriptions)
				.map((subscription) => [JSON.stringify(subscription), subscription]),
		);

		for (const [key, subscription] of this.#synced) {
			if (!wanted.has(key)) {
				this.#send(Op.Unsubscribe, subscription);
				this.#synced.delete(key);
			}
		}

		for (const [key, subscription] of wanted) {
			if (!this.#synced.has(key)) {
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
			this.#options.log.warn("Server stopped responding");
			this.#reconnect();
		}, this.#heartbeatTimeout);
	}

	/**
	 * Closes the socket without waiting for the server, which may never answer on a dead
	 * connection.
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

	#reconnect() {
		this.#disconnect();

		if (this.#closed) {
			return;
		}

		const delay = this.#backoff;
		this.#backoff = Math.min(this.#backoff * 2, MAX_BACKOFF);

		this.#options.log.info(`Reconnecting in ${delay / 1000}s`);

		clearTimeout(this.#retry);
		this.#retry = setTimeout(() => this.connect(), delay);
	}
}
