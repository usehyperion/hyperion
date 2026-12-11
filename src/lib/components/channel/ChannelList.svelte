<script lang="ts">
	import { SortableList, sortItems } from "@rodrigodagostino/svelte-sortable-list";
	import { flip } from "svelte/animate";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import Separator from "#lib/components/ui/Separator.svelte";
	import { storage } from "#lib/shell/stores.ts";

	import ChannelListItem from "./ChannelListItem.svelte";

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
		{:else}
			{#each group.channels as channel (channel.user.id)}
				<div animate:flip={{ duration: 500 }}>
					<ChannelListItem {channel} />
				</div>
			{/each}
		{/if}
	</div>
{/each}
