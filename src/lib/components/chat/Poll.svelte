<script lang="ts">
	import type { Poll } from "#lib/models/poll.svelte.ts";
	import Meter from "#lib/components/ui/Meter.svelte";
	import Username from "#lib/components/user/Username.svelte";
	import { IconEndPoll, IconPoll } from "#lib/icons.ts";
	import { everySecond } from "#lib/util/clock.ts";
	import { percent } from "#lib/util/math.ts";
	import { formatDuration } from "#lib/util/time.ts";

	import NoticeAction, { details, hide } from "./NoticeAction.svelte";

	interface Props {
		poll: Poll;
	}

	const { poll }: Props = $props();

	let expanded = $state(true);

	const remaining = $derived(
		Math.max(0, Math.ceil((poll.endsTimestamp - everySecond.now) / 1000)),
	);

	const status = $derived(
		poll.active && remaining > 0 ? `${formatDuration(remaining)} left` : "Ended",
	);

	const leading = $derived(Math.max(0, ...poll.choices.map((c) => c.votes)));
</script>

<div class="poll px-3 py-2 text-body" data-status={poll.status}>
	<div class="poll-header mb-1 flex items-center gap-1 text-detail text-fg-muted">
		<IconPoll class="size-3 shrink-0" />

		<span class="truncate">
			Poll {#if poll.creator}by <Username user={poll.creator} />{/if}
		</span>

		<span class="ml-auto shrink-0 whitespace-nowrap">{status}</span>

		<div class="-me-1 flex shrink-0 items-center gap-0.5">
			{#if poll.active && poll.channel.isMod}
				<NoticeAction icon={IconEndPoll} tooltip="End poll" onclick={() => poll.end()} />
			{/if}

			{@render details(expanded, () => (expanded = !expanded))}
			{@render hide(() => poll.hide())}
		</div>
	</div>

	<p class={["poll-title font-medium", expanded && "mb-1.5"]}>{poll.title}</p>

	{#if expanded}
		<ul class="flex flex-col gap-1.5">
			{#each poll.choices as choice (choice.id)}
				{const pct = $derived(percent(choice.votes, poll.totalVotes))}
				{const winner = $derived(!poll.active && choice.votes === leading && leading > 0)}

				<li class="poll-choice" data-winner={winner || undefined}>
					<div class="mb-0.5 flex items-center justify-between gap-2">
						<span class="truncate">{choice.title}</span>

						<span class="text-detail whitespace-nowrap text-fg-muted tabular-nums">
							{pct}% ({choice.votes})
						</span>
					</div>

					<Meter
						value={pct}
						aria-label={choice.title}
						indicatorClass={winner ? "bg-success" : undefined}
					/>
				</li>
			{/each}
		</ul>

		<p class="mt-1.5 text-detail text-fg-muted tabular-nums">
			{poll.totalVotes.toLocaleString()}
			{poll.totalVotes === 1 ? "vote" : "votes"}
		</p>
	{/if}
</div>
