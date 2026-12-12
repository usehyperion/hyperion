<script lang="ts">
	import { SortableList, sortItems } from "@rodrigodagostino/svelte-sortable-list";
	import { flip } from "svelte/animate";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import Separator from "#lib/components/ui/Separator.svelte";
	import { storage } from "#lib/shell/stores.ts";

	import ChannelListItem from "./ChannelListItem.svelte";

	const CLICK_GAP = 4;
	let press: PointerEvent | null = null;

	const sorted = $derived(
		app.channels
			.values()
			.toArray()
			.toSorted((a, b) => {
				if (a.stream.live !== b.stream.live) {
					return a.stream.live ? -1 : 1;
				}

				if (a.stream.live) {
					return b.stream.viewers - a.stream.viewers;
				}

				return a.user.username.localeCompare(b.user.username);
			}),
	);

	const userChannel = $derived(sorted.find((c) => c.id === app.user?.id) ?? null);

	const groups = $derived.by(() => {
		const pinned = { type: "Pinned", channels: [] as Channel[] };
		const ephemeral = { type: "Ephemeral", channels: [] as Channel[] };
		const online = { type: "Online", channels: [] as Channel[] };
		const offline = { type: "Offline", channels: [] as Channel[] };

		for (const channel of sorted) {
			if (channel.id === app.user?.id) {
				continue;
			}

			if (channel.pinned) {
				pinned.channels.push(channel);
			} else if (channel.ephemeral) {
				ephemeral.channels.push(channel);
			} else if (channel.stream.live) {
				online.channels.push(channel);
			} else {
				offline.channels.push(channel);
			}
		}

		pinned.channels.sort(
			(a, b) => storage.state.pinned.indexOf(a.id) - storage.state.pinned.indexOf(b.id),
		);

		return [pinned, ephemeral, online, offline].filter((g) => g.channels.length);
	});

	function onPinnedPointerDown(event: PointerEvent) {
		press = event.button === 0 ? event : null;
	}

	function onPinnedPointerUp(event: PointerEvent) {
		if (!press || !(event.target instanceof Element)) {
			return;
		}

		const moved = Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY);
		press = null;

		if (moved > CLICK_GAP) {
			return;
		}

		const id = event.target.closest(".ssl-item")?.id;
		const channel = id ? app.channels.get(id) : undefined;

		if (channel) {
			void app.open(channel);
		}
	}

	function onPinnedClick(event: MouseEvent) {
		// Pointer clicks are handled on release, so one that does reach the channel would open it
		// twice. Keyboard clicks have no detail and must go through.
		if (event.detail > 0) {
			event.stopPropagation();
		}
	}

	function reorderPinned(event: SortableList.RootEvents["ondragend"], channels: Channel[]) {
		const { draggedItemIndex, targetItemIndex, isCanceled } = event;

		if (isCanceled || targetItemIndex === null || draggedItemIndex === targetItemIndex) {
			return;
		}

		const ids = sortItems(
			channels.map((channel) => channel.id),
			draggedItemIndex,
			targetItemIndex,
		);

		// Keep pinned channels that aren't listed, e.g. ones that aren't loaded.
		storage.state.pinned = [...ids, ...storage.state.pinned.filter((id) => !ids.includes(id))];
	}
</script>

{#if userChannel}
	<div class="py-1">
		<ChannelListItem channel={userChannel} />
	</div>
{/if}

{#each groups as group}
	<Separator />

	<div class="py-1">
		{#if group.type === "Pinned"}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				onpointerdowncapture={onPinnedPointerDown}
				onpointerupcapture={onPinnedPointerUp}
				onclickcapture={onPinnedClick}
			>
				<SortableList.Root
					gap={0}
					hasLockedAxis
					hasBounds
					aria-label="Pinned channels"
					ondragend={(event) => reorderPinned(event, group.channels)}
				>
					{#each group.channels as channel, i (channel.user.id)}
						<SortableList.Item id={channel.id} index={i}>
							<ChannelListItem {channel} />
						</SortableList.Item>
					{/each}
				</SortableList.Root>
			</div>
		{:else}
			{#each group.channels as channel (channel.user.id)}
				<div animate:flip={{ duration: 500 }}>
					<ChannelListItem {channel} />
				</div>
			{/each}
		{/if}
	</div>
{/each}
