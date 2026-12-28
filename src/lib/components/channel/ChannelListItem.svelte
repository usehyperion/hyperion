<script lang="ts">
	import type { KeyboardEventHandler, PointerEventHandler } from "svelte/elements";
	import NumberFlow from "@number-flow/svelte";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import GuestList from "#lib/components/stream/GuestList.svelte";
	import Tooltip from "#lib/components/ui/Tooltip.svelte";
	import { IconEphemeral, IconPin, IconViewers } from "#lib/icons.ts";
	import { createChannelMenu } from "#lib/menus/channel-menu.ts";
	import { openMenu } from "#lib/menus/util.ts";
	import { channelTab } from "#lib/splits/tabs.ts";

	import ChannelIcon from "./ChannelIcon.svelte";

	interface Props {
		channel: Channel;

		/**
		 * Replaces dragging the channel into a split, which has to be started from here instead.
		 */
		onpointerdown?: PointerEventHandler<HTMLButtonElement>;
		onkeydown?: KeyboardEventHandler<HTMLButtonElement>;
	}

	const {
		channel,
		onpointerdown = (event) => app.splits.startDrag(event, channelTab(channel)),
		onkeydown,
	}: Props = $props();

	const dragging = $derived(app.splits.drag?.tab.id === channel.id);
	const focused = $derived(app.splits.focused?.active === channel.id);
	const open = $derived(focused || app.splits.paneOf(channel.id) !== null);

	const indicator = $derived.by(() => {
		if (focused) {
			return "h-5 bg-fg";
		}

		if (open) {
			return "h-2 bg-fg-muted group-hover/item:h-3.5 group-hover/item:bg-fg";
		}

		return "h-0 group-hover/item:h-2 group-hover/item:bg-fg";
	});
</script>

{#snippet indicators()}
	{#if channel.pinned}
		<IconPin class="size-3 shrink-0" />
	{/if}

	{#if channel.ephemeral}
		<IconEphemeral class="size-3 shrink-0" />
	{/if}
{/snippet}

{#snippet details()}
	{#if channel.stream.live}
		<div class="space-y-0.5">
			<div class="flex items-center gap-1">
				{@render indicators()}

				<div
					class="stream-tooltip-channel overflow-hidden text-ellipsis whitespace-nowrap text-accent"
				>
					<span class="font-semibold">
						{channel.user.displayName}
					</span>{#if channel.stream.game}&nbsp;&bullet; {channel.stream.game.name}{/if}
				</div>
			</div>

			<p class="line-clamp-2">{channel.stream.title}</p>

			<div class="flex items-center gap-1 text-live">
				<IconViewers class="size-3" />

				<p class="text-detail">
					<NumberFlow class="tabular-nums" value={channel.stream.viewers} /> viewers
				</p>
			</div>

			{#if channel.stream.guests.size}
				<GuestList {channel} tooltip />
			{/if}
		</div>
	{:else}
		<div class="flex items-center gap-1">
			{@render indicators()}
			<span class="font-semibold">{channel.user.displayName}</span>
		</div>
	{/if}
{/snippet}

<Tooltip class="max-w-64 px-2 py-1.5 text-detail" delay={0} side="right" sideOffset={4}>
	{#snippet trigger(props)}
		<button
			class={[
				"channel-list-item group/item relative flex w-full cursor-pointer items-center justify-center py-1.5",
				dragging && "opacity-70",
			]}
			aria-label={channel.user.displayName}
			data-live={channel.stream.live}
			data-pinned={channel.pinned || undefined}
			data-ephemeral={channel.ephemeral || undefined}
			{...props}
			onclick={() => app.open(channel)}
			oncontextmenu={(event) => openMenu(event, () => createChannelMenu(channel))}
			{onpointerdown}
			{onkeydown}
		>
			<span
				class={[
					"absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full transition-[height,background-color] duration-200 ease-out-quint",
					indicator,
					dragging && "invisible",
				]}
				aria-hidden="true"
			></span>

			<ChannelIcon {channel} />
		</button>
	{/snippet}

	{@render details()}
</Tooltip>
