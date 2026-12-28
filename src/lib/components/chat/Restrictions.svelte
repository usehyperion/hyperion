<script lang="ts">
	import type { Chat } from "#lib/models/chat.svelte.ts";
	import Popover from "#lib/components/ui/Popover.svelte";
	import { formatDuration } from "#lib/util/time.ts";

	interface Props {
		chat: Chat;
	}

	const { chat }: Props = $props();

	// Ordered by precedence; the first active mode is shown in the input.
	const modes = $derived.by(() => {
		const { mode } = chat;

		return [
			{
				label: "Subscriber only",
				active: mode.subOnly,
				seconds: 0,
			},
			{
				label: "Follower only",
				active: mode.followerOnly !== null,
				seconds: (mode.followerOnly ?? 0) * 60,
			},
			{
				label: "Slow mode",
				active: mode.slow > 0,
				seconds: mode.slow,
			},
			{
				label: "Unique messages",
				active: mode.unique,
				seconds: 0,
			},
			{
				label: "Emote only",
				active: mode.emoteOnly,
				seconds: 0,
			},
		];
	});

	const topMostActive = $derived(modes.find((m) => m.active));
</script>

<Popover class="w-max text-detail" aria-label="Chat restrictions">
	{#snippet trigger(props)}
		<button
			{...props}
			class={[
				"chat-restrictions flex h-control-sm items-center gap-1.5 rounded-sm text-detail",
				topMostActive ? "text-warning" : "text-fg-faint",
			]}
		>
			<div class="status-dot size-1.5 rounded-full bg-current/50"></div>

			{topMostActive?.label ?? "No restrictions"}
		</button>
	{/snippet}

	<ul class="space-y-1">
		{#each modes as mode (mode.label)}
			<li
				class={[
					"flex items-center gap-1.5",
					mode.active ? "text-warning" : "text-fg-muted",
				]}
			>
				<div class="status-dot size-1.5 rounded-full bg-current/50"></div>

				{mode.label}

				{#if mode.seconds > 0}
					({formatDuration(mode.seconds)})
				{/if}
			</li>
		{/each}
	</ul>
</Popover>
