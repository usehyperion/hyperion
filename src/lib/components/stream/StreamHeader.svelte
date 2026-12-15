<script lang="ts">
	import dayjs from "dayjs";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import Tooltip from "#lib/components/ui/Tooltip.svelte";
	import { IconLoading, IconUptime } from "#lib/icons.ts";
	import { everyMinute, everySecond } from "#lib/util/clock.ts";

	import GuestList from "./GuestList.svelte";
	import StreamInfo from "./StreamInfo.svelte";
	import ViewerList from "./ViewerList.svelte";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();

	let header = $state<HTMLElement | null>(null);

	const stream = $derived(channel.stream);
	const lastStarted = $derived(
		stream.startedAt ? dayjs(stream.startedAt).from(everyMinute.now) : "",
	);

	const uptime = $derived.by(() => {
		if (!stream.startedAt) {
			return "";
		}

		const diff = dayjs.duration(everySecond.now - stream.startedAt.getTime());
		const hours = Math.floor(diff.asHours()).toString().padStart(2, "0");

		return `${hours}:${diff.format("mm:ss")}`;
	});

	const started = $derived.by(() => {
		const date = dayjs(stream.startedAt);

		return date.format(
			date.isSame(dayjs(), "day") ? "[Started at] LT" : "[Started] MMM D [at] LT",
		);
	});
</script>

<header
	class="stream-header @container flex h-8 shrink-0 items-center gap-0.5 border-b border-line bg-surface-2 px-1 text-detail"
	data-live={stream.live}
	bind:this={header}
>
	{#if !stream.loaded}
		<div class="stream-loading flex h-6 items-center gap-1.5 px-1.5 text-fg-muted">
			<IconLoading class="size-3.5 animate-spin text-fg-faint" aria-hidden="true" />
			Loading stream...
		</div>
	{:else}
		<StreamInfo {channel} anchor={header} />

		{#if stream.live}
			{#if stream.guests.size}
				<GuestList {channel} />
			{/if}

			<Tooltip type="description" side="bottom">
				{#snippet trigger(props)}
					<div
						{...props}
						class="stream-uptime hidden h-6 shrink-0 items-center gap-1 rounded-control px-1.5 text-fg-muted tabular-nums @2xs:flex"
					>
						<IconUptime class="size-3.5 text-fg-faint" aria-hidden="true" />

						<span class="sr-only">Uptime</span>
						{uptime}
					</div>
				{/snippet}

				{started}
			</Tooltip>
		{:else if stream.startedAt}
			<Tooltip type="description" side="bottom">
				{#snippet trigger(props)}
					<div
						{...props}
						class="stream-last-live hidden h-6 shrink-0 items-center gap-1 rounded-control px-1.5 text-fg-muted @2xs:flex"
					>
						<IconUptime class="size-3.5 text-fg-faint" aria-hidden="true" />

						<span class="sr-only">Last stream started</span>
						{lastStarted}
					</div>
				{/snippet}

				{dayjs(stream.startedAt).format("[Last stream started] LLL")}
			</Tooltip>
		{/if}

		<ViewerList {channel} />
	{/if}
</header>
