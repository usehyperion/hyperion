<script lang="ts">
	import type { Attachment } from "svelte/attachments";

	import type { Channel } from "#lib/models/channel.svelte.js";

	import StreamTooltip from "../stream/StreamTooltip.svelte";
	import ChannelIcon from "./ChannelIcon.svelte";

	interface Props {
		channel: Channel;
		dragging?: boolean;
		attach?: Attachment<HTMLElement>;
	}

	const { channel, dragging = false, attach }: Props = $props();
</script>

<div class="relative" {@attach attach}>
	<div class={[dragging && "invisible"]}>
		<StreamTooltip {channel} />
	</div>

	{#if dragging}
		<div class="absolute inset-0 flex items-center justify-center opacity-70">
			<ChannelIcon {channel} />
		</div>
	{/if}
</div>
