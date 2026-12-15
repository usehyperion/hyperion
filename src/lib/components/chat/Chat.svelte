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
	bind:this={scroller}
>
	{#snippet children(message, i)}
		{@const prev = chat.messages[i - 1]}
		{@const isNewDay =
			prev && prev.timestamp.toDateString() !== message.timestamp.toDateString()}

		{#if isNewDay}
			<ChatSeparator class="date-separator">
				<time datetime={message.timestamp.toISOString()}>
					{message.timestamp.toLocaleDateString(navigator.languages, {
						dateStyle: "long",
					})}
				</time>
			</ChatSeparator>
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

		{@const next = chat.messages.at(i + 1)}
		{@const nextRecent = next?.recent}

		{#if message === lastRead && next && settings.state["chat.newSeparator"]}
			<ChatSeparator class="new-separator text-accent">New messages</ChatSeparator>
		{/if}

		{#if message.recent && !nextRecent && settings.state["chat.messages.history.separator"]}
			<ChatSeparator class="live-separator text-live">Live messages</ChatSeparator>
		{/if}
	{/snippet}
</ReverseScroll>
