<script lang="ts">
	import { tick } from "svelte";
	import { flip } from "svelte/animate";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import { storage } from "#lib/shell/stores.ts";
	import { channelTab } from "#lib/splits/tabs.ts";

	import ChannelListItem from "./ChannelListItem.svelte";

	interface Props {
		channels: Channel[];
	}

	const { channels }: Props = $props();

	let list: HTMLElement;

	function move(id: string, over: Channel | undefined) {
		if (!over || over.id === id) {
			return;
		}

		const { pinned } = storage.state;

		storage.state.pinned = pinned
			.toSpliced(pinned.indexOf(id), 1)
			.toSpliced(pinned.indexOf(over.id), 0, id);
	}

	async function drag(event: PointerEvent, channel: Channel) {
		const previous = [...storage.state.pinned];

		const target = await app.splits.startDrag(event, channelTab(channel), {
			onMove({ clientX, clientY }) {
				const box = list.getBoundingClientRect();

				if (clientX < box.left || clientX > box.right) {
					return;
				}

				// Every item is as tall as the others. Measuring them instead would read their
				// positions halfway through the animation.
				const index = Math.floor(((clientY - box.top) / box.height) * channels.length);
				move(channel.id, channels[index]);
			},
		});

		if (target) {
			storage.state.pinned = previous;
		}
	}

	async function moveWithKeys(event: KeyboardEvent, index: number) {
		const offset = { ArrowUp: -1, ArrowDown: 1 }[event.key];

		if (!event.altKey || event.ctrlKey || event.metaKey || !offset) {
			return;
		}

		event.preventDefault();

		const item = event.currentTarget;
		move(channels[index].id, channels[index + offset]);

		// Moving an element in the document takes focus away from it.
		await tick();

		if (item instanceof HTMLElement) {
			item.focus();
		}
	}
</script>

<div bind:this={list}>
	{#each channels as channel, i (channel.id)}
		<div animate:flip={{ duration: 200 }}>
			<ChannelListItem
				{channel}
				onpointerdown={(event) => drag(event, channel)}
				onkeydown={(event) => moveWithKeys(event, i)}
			/>
		</div>
	{/each}
</div>
