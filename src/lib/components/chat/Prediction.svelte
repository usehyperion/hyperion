<script lang="ts">
	import type { Prediction } from "#lib/models/prediction.svelte.ts";
	import Meter from "#lib/components/ui/Meter.svelte";
	import Tooltip from "#lib/components/ui/Tooltip.svelte";
	import Username from "#lib/components/user/Username.svelte";
	import {
		IconCancelPrediction,
		IconLockPrediction,
		IconPrediction,
		IconWinner,
	} from "#lib/icons.ts";
	import { duelColor } from "#lib/models/prediction.svelte.ts";
	import { everySecond } from "#lib/util/clock.ts";
	import { percent } from "#lib/util/math.ts";
	import { formatDuration } from "#lib/util/time.ts";

	import NoticeAction, { details, hide } from "./NoticeAction.svelte";

	interface Props {
		prediction: Prediction;
	}

	const { prediction }: Props = $props();

	const DUEL = {
		BLUE: "bg-blue-500",
		PINK: "bg-pink-500",
	};

	const RAINBOW = [
		"bg-red-500",
		"bg-orange-500",
		"bg-yellow-500",
		"bg-green-500",
		"bg-teal-500",
		"bg-cyan-500",
		"bg-blue-500",
		"bg-indigo-500",
		"bg-violet-500",
		"bg-fuchsia-500",
	];

	let expanded = $state(true);

	const remaining = $derived(
		Math.max(0, Math.ceil((prediction.locksTimestamp - everySecond.now) / 1000)),
	);

	const status = $derived.by(() => {
		switch (prediction.status) {
			case "ACTIVE":
				return remaining > 0 ? `${formatDuration(remaining)} left` : "Locking";
			case "LOCKED":
				return "Locked";
			case "RESOLVE_PENDING":
				return "Resolving";
			case "RESOLVED":
				return "Resolved";
			case "CANCEL_PENDING":
				return "Refunding";
			case "CANCELED":
				return "Refunded";
		}
	});

	function colorFor(index: number) {
		const duel = duelColor(index, prediction.outcomes.length);
		return duel ? DUEL[duel] : RAINBOW[index];
	}

	function ratio(points: number) {
		return points > 0 ? prediction.totalPoints / points : 0;
	}
</script>

<div class="prediction px-3 py-2 text-body" data-status={prediction.status}>
	<div class="prediction-header mb-1 flex items-center gap-1 text-detail text-fg-muted">
		<IconPrediction class="size-3 shrink-0" />

		<span class="truncate">
			Prediction {#if prediction.creator}by <Username user={prediction.creator} />{/if}
		</span>

		<span class="ml-auto shrink-0 whitespace-nowrap">{status}</span>

		<div class="-me-1 flex shrink-0 items-center gap-0.5">
			{#if prediction.channel.isMod}
				{#if prediction.status === "ACTIVE"}
					<NoticeAction
						icon={IconLockPrediction}
						tooltip="Lock prediction"
						onclick={() => prediction.lock()}
					/>
				{/if}

				{#if prediction.open}
					<NoticeAction
						icon={IconCancelPrediction}
						tooltip="Cancel prediction"
						onclick={() => prediction.cancel()}
					/>
				{/if}
			{/if}

			{@render details(expanded, () => (expanded = !expanded))}
			{@render hide(() => prediction.hide())}
		</div>
	</div>

	<p class={["prediction-title font-medium", expanded && "mb-1.5"]}>{prediction.title}</p>

	{#if expanded}
		<ul class="flex flex-col gap-1.5">
			{#each prediction.outcomes as outcome, i (outcome.id)}
				{const pct = $derived(percent(outcome.points, prediction.totalPoints))}
				{const won = $derived(
					prediction.status === "RESOLVED" && prediction.winningOutcomeId === outcome.id,
				)}
				{const lost = $derived(
					prediction.status === "RESOLVED" && prediction.winningOutcomeId !== outcome.id,
				)}

				<li
					class="prediction-outcome flex flex-col"
					data-won={won || undefined}
					data-lost={lost || undefined}
				>
					<div class="mb-0.5 flex items-center gap-1.5">
						<span class="truncate">{outcome.title}</span>

						{#if won}
							<IconWinner class="size-3 shrink-0 text-warning" />
						{/if}

						<span
							class="ml-auto shrink-0 text-detail whitespace-nowrap text-fg-muted tabular-nums"
						>
							{pct}% ({outcome.points.toLocaleString()})
						</span>

						{#if prediction.channel.isMod && prediction.open}
							<NoticeAction
								icon={IconWinner}
								tooltip="Resolve as winner"
								onclick={() => prediction.resolve(outcome.id)}
							/>
						{/if}
					</div>

					<Tooltip class="flex flex-col gap-0.5">
						{#snippet trigger(props)}
							<Meter
								class={[lost && "opacity-25"]}
								value={pct}
								aria-label={outcome.title}
								indicatorClass={colorFor(i)}
								{...props}
							/>
						{/snippet}

						<span class="flex items-center gap-1 font-medium">
							<span class={["status-dot size-2 shrink-0 rounded-full", colorFor(i)]}
							></span>

							{outcome.title}

							{#if won}
								<IconWinner class="size-3 text-warning" />
							{/if}
						</span>

						<span>{outcome.points.toLocaleString()} points ({pct}%)</span>

						<span>
							{outcome.users.toLocaleString()}
							{outcome.users === 1 ? "predictor" : "predictors"}
						</span>

						<span>Returns {ratio(outcome.points).toFixed(2)}&times;</span>
					</Tooltip>
				</li>
			{/each}
		</ul>

		<p class="mt-1.5 text-detail text-fg-muted tabular-nums">
			{prediction.totalPoints.toLocaleString()} points ·
			{prediction.totalUsers.toLocaleString()}
			{prediction.totalUsers === 1 ? "predictor" : "predictors"}
		</p>
	{/if}
</div>
