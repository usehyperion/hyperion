import type { Component, ComponentProps } from "svelte";

import type { Channel } from "#lib/models/channel.svelte.ts";

import { Message } from "./message.svelte";

export interface EventMeta {
	deleted: boolean;
	recent: boolean;
	timestamp: number;
	bare: boolean;

	/**
	 * Identifies the kind of event for themes when the component isn't one of the app's own.
	 */
	type?: string;

	/**
	 * The id of the plugin that added the event.
	 */
	plugin?: string;
}

/**
 * A channel event rendered by the component that represents its kind.
 */
export class EventMessage<C extends Component<any> = Component<any>> extends Message {
	public override readonly [Symbol.toStringTag] = "EventMessage";

	public override readonly id = crypto.randomUUID();
	public override readonly text = "";

	/**
	 * Whether to render the component without the event chrome.
	 */
	public readonly bare: boolean;
	public readonly type?: string;
	public readonly plugin?: string;

	public constructor(
		channel: Channel,
		public readonly component: C,
		public readonly props: ComponentProps<C>,
		meta?: Partial<EventMeta>,
	) {
		super(channel, {
			timestamp: meta?.timestamp ?? Date.now(),
			deleted: meta?.deleted ?? false,
			recent: meta?.recent ?? false,
		});

		this.bare = meta?.bare ?? false;
		this.type = meta?.type;
		this.plugin = meta?.plugin;
	}
}
