<script lang="ts">
	import NumberFlow from "@number-flow/svelte";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import { IconEphemeral, IconPin, IconViewers } from "#lib/icons.ts";
	import { createChannelMenu } from "#lib/menus/channel-menu.ts";
	import { useSidebar } from "#lib/shell/sidebar.svelte.ts";
	import { openMenu } from "#lib/util/index.ts";

	import ChannelIcon from "../channel/ChannelIcon.svelte";
	import Tooltip from "../ui/Tooltip.svelte";
	import GuestList from "./GuestList.svelte";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();

	const sidebar = useSidebar();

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

<Tooltip class="max-w-64 px-2 py-1.5 text-detail" delay={0} side="right" sideOffset={4}>
	{#snippet trigger(props)}
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="channel-list-item group/item relative flex cursor-pointer items-center justify-center py-1.5"
			data-live={channel.stream.live}
			data-pinned={channel.pinned || undefined}
			data-ephemeral={channel.ephemeral || undefined}
			{...props}
			onclick={() => app.open(channel)}
			oncontextmenu={(event) => openMenu(event, () => createChannelMenu(channel))}
		>
			<span
				class={[
					"absolute top-1/2 left-0 w-1 -translate-y-1/2 rounded-r-full transition-[height,background-color] duration-200 ease-out-quint",
					indicator,
				]}
				aria-hidden="true"
			></span>

			<ChannelIcon {channel} />
		</div>
	{/snippet}

	{@render details()}
</Tooltip>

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
