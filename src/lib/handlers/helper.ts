import type { Channel } from "#lib/models/channel.svelte.ts";
import type { IrcMessageMap } from "#lib/twitch/irc.ts";
import type { PubSubData, PubSubTopicMap } from "#lib/twitch/pubsub.ts";
import { app } from "#lib/app.svelte.ts";

interface SourceData {
	irc: IrcMessageMap;
	pubsub: { [K in keyof PubSubTopicMap]: PubSubData<K> };
}

export type Source = keyof SourceData;

export interface Handler {
	source: Source;
	name: string;
	handle: (data: any) => Promise<void> | void;
}

interface HandlerDefinition<S extends Source, K extends keyof SourceData[S]> {
	name: K;
	handle: (data: SourceData[S][K]) => Promise<void> | void;
}

interface ChannelHandlerDefinition<S extends Source, K extends keyof SourceData[S]> {
	name: K;
	handle: (data: SourceData[S][K], channel: Channel) => Promise<void> | void;
}

interface ChannelRef {
	target_id?: string;
	channel_id?: string;
	channel_login?: string | null;
}

export function defineHandler<S extends Source, K extends keyof SourceData[S] & string>(
	source: S,
	handler: HandlerDefinition<S, K>,
): Handler {
	return { source, ...handler };
}

function channelOf(ref: ChannelRef) {
	const id = ref.target_id ?? ref.channel_id;

	if (id) {
		return app.channels.get(id);
	}

	return ref.channel_login ? app.channels.getByLogin(ref.channel_login) : undefined;
}

/**
 * Defines a handler for messages about a channel, which are ignored if the channel isn't known.
 */
export function defineChannelHandler<S extends Source, K extends keyof SourceData[S] & string>(
	source: S,
	handler: ChannelHandlerDefinition<S, K>,
): Handler {
	return {
		source,
		name: handler.name,
		async handle(data) {
			const channel = channelOf(data);

			if (channel) {
				await handler.handle(data, channel);
			}
		},
	};
}

export function reportedByPubSub(channel: Channel, recent: boolean) {
	return !recent && channel.receivesModActions;
}
