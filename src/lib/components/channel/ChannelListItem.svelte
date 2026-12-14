<script lang="ts">
	import { createDraggable } from "@dnd-kit/svelte";
	import { createSortable } from "@dnd-kit/svelte/sortable";
	import NumberFlow from "@number-flow/svelte";
	import { untrack } from "svelte";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import { IconEphemeral, IconPin, IconViewers } from "#lib/icons.ts";
	import { createChannelMenu } from "#lib/menus/channel-menu.ts";
	import { useSidebar } from "#lib/shell/sidebar.svelte.ts";
	import { openMenu } from "#lib/util/index.ts";

	import GuestList from "../stream/GuestList.svelte";
	import Tooltip from "../ui/Tooltip.svelte";
	import ChannelIcon from "./ChannelIcon.svelte";

	interface Props {
		channel: Channel;

		/**
		 * Position within the pinned group. When set, the item can only be reordered among other
		 * pinned channels instead of dragged into splits.
		 */
		index?: number;
	}

	const { channel, index }: Props = $props();

	const sidebar = useSidebar();

	const data = $derived({
		kind: "channel",
		id: channel.id,
		ephemeral: channel.ephemeral,
	});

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

	// Pinned and unpinned channels render in separate keyed blocks, so an item
	// is remounted rather than switching between the two when its group changes.
	const dnd = untrack(() => {
		if (index === undefined) {
			return createDraggable({
				type: "channel",
				get id() {
					return `channel:${channel.id}`;
				},
				get data() {
					return data;
				},
			});
		}

		return createSortable({
			type: "pinned",
			accept: ["pinned"],
			get id() {
				return channel.id;
			},
			get index() {
				return index;
			},
			get data() {
				return data;
			},
		});
	});
</script>

{#snippet indicators()}
	{#if channel.pinned}
		<IconPin />
	{/if}

	{#if channel.ephemeral}
		<IconEphemeral />
	{/if}
{/snippet}

{#snippet details()}
	{#if channel.stream.live}
		<div class="space-y-0.5">
			{#if !sidebar.collapsed}
				<div class="flex items-center gap-1">
					{@render indicators()}

					<div
						class="stream-tooltip-channel overflow-hidden text-ellipsis whitespace-nowrap text-accent"
					>
						{channel.user.displayName}{#if channel.stream.game}
							&bullet; {channel.stream.game.name}{/if}
					</div>
				</div>
			{/if}

			<p class="line-clamp-2">{channel.stream.title}</p>

			{#if !sidebar.collapsed}
				<div class="flex items-center text-live">
					<IconViewers class="mr-1 size-3" />

					<p class="text-detail">
						<NumberFlow class="tabular-nums" value={channel.stream.viewers} /> viewers
					</p>
				</div>
			{/if}

			{#if channel.stream.guests.size}
				<GuestList {channel} tooltip />
			{/if}
		</div>
	{:else if !sidebar.collapsed}
		<div class="flex items-center gap-1">
			{@render indicators()}
			{channel.user.displayName}
		</div>
	{/if}
{/snippet}

<Tooltip class="max-w-64 px-2 py-1.5 text-detail" delay={0} side="right" sideOffset={4}>
	{#snippet trigger(props)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class={[
				"channel-list-item group/item relative flex cursor-pointer items-center justify-center py-1.5",
				dnd.isDragging && "opacity-70",
			]}
			data-live={channel.stream.live}
			data-pinned={channel.pinned || undefined}
			data-ephemeral={channel.ephemeral || undefined}
			{...props}
			onclick={() => app.open(channel)}
			oncontextmenu={(event) => openMenu(event, () => createChannelMenu(channel))}
			{@attach dnd.attach}
		>
			<span
				class={[
					"absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full transition-[height,background-color] duration-200 ease-out-quint",
					indicator,
					dnd.isDragging && "invisible",
				]}
				aria-hidden="true"
			></span>

			<ChannelIcon {channel} />
		</div>
	{/snippet}

	{@render details()}
</Tooltip>
