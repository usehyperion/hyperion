<script lang="ts">
	import { on } from "svelte/events";

	import type { Channel } from "#lib/models/channel.svelte.js";

	import { CHANNEL_MIME } from "#lib/splits/layout.js";

	import ChannelListItem from "./channel/ChannelListItem.svelte";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();

	let dragging = $state(false);

	// A native drag, since the workspace only accepts drops from outside it
	// through `DataTransfer`.
	function draggable(node: HTMLElement) {
		node.draggable = true;

		const offStart = on(node, "dragstart", (event) => {
			event.dataTransfer?.setData(CHANNEL_MIME, channel.id);
			dragging = true;
		});

		const offEnd = on(node, "dragend", () => {
			dragging = false;
		});

		return () => {
			offStart();
			offEnd();
		};
	}
</script>

<ChannelListItem {channel} {dragging} attach={draggable} />
