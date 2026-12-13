<script lang="ts">
	import type { KeyboardEventHandler } from "svelte/elements";

	import ChatSeparator from "#lib/components/chat/ChatSeparator.svelte";
	import ReverseScroll from "#lib/components/ReverseScroll.svelte";
	import Timestamp from "#lib/components/Timestamp.svelte";
	import Avatar from "#lib/components/ui/Avatar.svelte";
	import Input from "#lib/components/ui/Input.svelte";
	import Username from "#lib/components/user/Username.svelte";
	import { log } from "#lib/log.ts";

	const { data } = $props();

	// Messages are read as they arrive while the thread is open.
	$effect(() => {
		if (!data.whisper.unread) {
			return;
		}

		data.whisper.markRead().catch(log.swallow("Failed to mark whisper as read"));
	});

	let sendError = $state<string | null>(null);

	const send: KeyboardEventHandler<HTMLInputElement> = async (event) => {
		if (event.key !== "Enter") {
			return;
		}

		const input = event.currentTarget;
		const value = input.value.trim();

		if (!value) {
			return;
		}

		const whisper = data.whisper;
		input.value = "";

		try {
			await whisper.send(value);
			sendError = null;
		} catch (error) {
			log.error("Failed to send whisper", error);
			sendError = "Your whisper could not be sent.";

			if (data.whisper === whisper && !input.value) {
				input.value = value;
			}
		}
	};
</script>

<div class="whisper-thread flex h-full flex-col">
	<div class="min-h-0 grow">
		<!-- Start each thread scrolled to the end. -->
		{#key data.whisper}
			<ReverseScroll
				class="text-body"
				data={data.whisper.messages}
				getKey={(message) => message.id}
				lazy={data.whisper.hasOlder}
				onloadmore={() => data.whisper.loadOlder()}
			>
				{#snippet children(message, i)}
					{@const prev = data.whisper.messages[i - 1]}
					{@const isNewDay =
						!prev || prev.createdAt.toDateString() !== message.createdAt.toDateString()}

					{#if isNewDay}
						<ChatSeparator class="date-separator my-3">
							<time datetime={message.createdAt.toISOString()}>
								{message.createdAt.toLocaleDateString(navigator.languages, {
									dateStyle: "long",
								})}
							</time>
						</ChatSeparator>
					{/if}

					<div
						class={[
							"whisper-message flex items-start gap-2.5 px-5 py-3 transition-colors hover:bg-tint",
							!isNewDay && "border-t",
						]}
					>
						<Avatar
							src={message.user.avatarUrl}
							alt={message.user.displayName}
							width="40"
							height="40"
						/>

						<div class="flex w-full flex-col">
							<div class="flex w-full items-center justify-between gap-2">
								<Username user={message.user} />
								<Timestamp date={message.createdAt} />
							</div>

							<p>{message.text}</p>
						</div>
					</div>
				{/snippet}
			</ReverseScroll>
		{/key}
	</div>

	<div class="p-2">
		{#if sendError}
			<p class="mb-1 text-body text-danger">{sendError}</p>
		{/if}

		<Input
			class="whisper-input h-12"
			autocapitalize="off"
			autocorrect="off"
			placeholder="Send a message"
			onkeydown={send}
		/>
	</div>
</div>
