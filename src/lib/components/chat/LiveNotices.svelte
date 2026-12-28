<script lang="ts">
	import type { Snippet } from "svelte";

	import type { Chat } from "#lib/models/chat.svelte.ts";
	import type { Notice } from "#lib/models/notice.svelte.ts";
	import type { Pin as PinModel } from "#lib/models/pin.svelte.ts";
	import type { Poll as PollModel } from "#lib/models/poll.svelte.ts";
	import type { Prediction as PredictionModel } from "#lib/models/prediction.svelte.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import { IconNext, IconPrevious } from "#lib/icons.ts";

	import Pin from "./Pin.svelte";
	import Poll from "./Poll.svelte";
	import Prediction from "./Prediction.svelte";

	interface Props {
		chat: Chat;
	}

	const { chat }: Props = $props();

	let selected = $state(0);

	const notices = $derived(
		[
			entry("Pinned message", chat.pinned, pinNotice),
			entry("Poll", chat.channel.poll, pollNotice),
			entry("Prediction", chat.channel.prediction, predictionNotice),
		].filter((notice) => notice !== null),
	);

	const index = $derived(Math.min(selected, Math.max(0, notices.length - 1)));
	const active = $derived(notices.at(index));

	function entry<T extends Notice>(label: string, notice: T | null, render: Snippet<[T]>) {
		if (!notice || notice.hidden) {
			return null;
		}

		return {
			label,
			notice,
			render: render as Snippet<[Notice]>,
		};
	}

	function cycle(delta: number) {
		selected = (index + delta + notices.length) % notices.length;
	}
</script>

{#if notices.length}
	<div class="live-notices popup-surface absolute inset-x-2 top-2 z-10 overflow-hidden">
		{#if notices.length > 1}
			<div
				class="live-notices-nav flex items-center gap-1 border-b px-1 py-0.5 text-detail text-fg-muted"
			>
				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Previous notice"
					onclick={() => cycle(-1)}
				>
					<IconPrevious class="size-3.5" />
				</Button>

				<span class="truncate">{active?.label}</span>

				<div class="ml-auto flex items-center">
					{#each notices as notice, i (notice.label)}
						<button
							class="flex h-control-sm w-4 items-center justify-center rounded-sm"
							type="button"
							aria-label="Show {notice.label}"
							aria-current={i === index}
							onclick={() => (selected = i)}
						>
							<span
								class={[
									"status-dot size-1.5 rounded-full transition-colors",
									i === index ? "bg-fg" : "bg-fg-muted opacity-40",
								]}
							></span>
						</button>
					{/each}

					<span class="ml-1 tabular-nums">{index + 1}/{notices.length}</span>
				</div>

				<Button
					size="icon-sm"
					variant="ghost"
					aria-label="Next notice"
					onclick={() => cycle(1)}
				>
					<IconNext class="size-3.5" />
				</Button>
			</div>
		{/if}

		{#if active}
			{@render active.render(active.notice)}
		{/if}
	</div>
{/if}

{#snippet pinNotice(pin: PinModel)}
	<Pin {pin} />
{/snippet}

{#snippet pollNotice(poll: PollModel)}
	<Poll {poll} />
{/snippet}

{#snippet predictionNotice(prediction: PredictionModel)}
	<Prediction {prediction} />
{/snippet}
