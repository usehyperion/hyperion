import type { IrcMessage } from "#lib/twitch/irc.ts";
import type { PubSubMessage } from "#lib/twitch/pubsub.ts";
import { log } from "#lib/log.ts";

import type { Handler } from "./helper";

const handlers = new Map<string, Handler>();

const imports = import.meta.glob<Handler>(["./irc/*.ts", "./pubsub/*.ts"], {
	eager: true,
	import: "default",
});

for (const handler of Object.values(imports)) {
	handlers.set(`${handler.source}:${handler.name}`, handler);
}

log.info(`Registered ${handlers.size} handlers`);

type Incoming = ["irc", IrcMessage] | ["pubsub", PubSubMessage];

export async function dispatch(...[source, message]: Incoming) {
	const [key, payload] =
		source === "irc"
			? [message.type, message]
			: [message.topic, { ...message.message, target_id: message.target_id }];

	const handler = handlers.get(`${source}:${key}`);

	if (!handler) {
		void log.debug(`No handler for ${source}:${key}`);
		return;
	}

	try {
		await handler.handle(payload);
	} catch (error) {
		log.error(`Handler for ${source}:${key} failed`, error);
	}
}
