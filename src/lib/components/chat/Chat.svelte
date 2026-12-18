<script lang="ts">
	import { untrack } from "svelte";

	import type { Chat } from "#lib/models/chat.svelte.ts";
	import type { Message } from "#lib/models/message/message.svelte.ts";
	import AutoMod from "#lib/components/message/AutoMod.svelte";
	import Event from "#lib/components/message/Event.svelte";
	import Notification from "#lib/components/message/Notification.svelte";
	import UserMessage from "#lib/components/message/UserMessage.svelte";
	import ReverseScroll from "#lib/components/ReverseScroll.svelte";
	import { settings } from "#lib/settings.ts";

	import ChatSeparator from "./ChatSeparator.svelte";
	import DateSeparator from "./DateSeparator.svelte";

	interface Props {
		chat: Chat;
	}

	const { chat }: Props = $props();

	let lastRead = $state<Message | null>(null);
	let scroller = $state<ReturnType<typeof ReverseScroll>>();

	$effect(() => {
		const target = chat.jumpTarget;

		if (!target) {
			return;
		}

		untrack(() => {
			const index = chat.messages.findIndex((message) => message.id === target.id);

			if (index !== -1) {
				scroller?.scrollToIndex(index);
			}
		});
	});

	function markerColor(message: Message) {
		if (!message.isUser()) {
			return null;
		}

		if (message.event) {
			return message.source.user.color;
		}

		if (message.autoMod || message.redemption) {
			return null;
		}

		if (message.highlighted) {
			return message.source.user.color;
		}

		return message.highlight?.config.color ?? null;
	}
</script>

<svelte:window
	onblur={() => {
		lastRead = chat.messages.at(-1) ?? null;
	}}
	onfocus={() => {
		if (lastRead === chat.messages.at(-1)) {
			lastRead = null;
		}
	}}
/>

<ReverseScroll
	class="chat text-body"
	data={chat.messages}
	getKey={(message) => message.id}
	onpause={(paused) => (chat.paused = paused)}
	getMarkerColor={markerColor}
	bind:this={scroller}
>
	{#snippet children(message, i)}
		{const prev = $derived(chat.messages[i - 1])}

		{#if prev && prev.timestamp.toDateString() !== message.timestamp.toDateString()}
			<DateSeparator date={message.timestamp} />
		{/if}

		{#if message.isEvent()}
			<Event {message} />
		{:else if message.isUser()}
			{#if message.event}
				<Notification {message} />
			{:else if message.autoMod}
				<AutoMod {message} metadata={message.autoMod} />
			{:else}
				<UserMessage {message} />
			{/if}
		{/if}

		{const next = $derived(chat.messages.at(i + 1))}
		{const nextRecent = $derived(next?.recent)}

		{#if message === lastRead && next && settings.state["chat.newSeparator"]}
			<ChatSeparator class="new-separator text-accent">New messages</ChatSeparator>
		{/if}

		{#if message.recent && !nextRecent && settings.state["chat.messages.history.separator"]}
			<ChatSeparator class="live-separator text-live">Live messages</ChatSeparator>
		{/if}
	{/snippet}
</ReverseScroll>
