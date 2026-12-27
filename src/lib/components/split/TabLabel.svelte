<script lang="ts">
	import type { ChannelTab } from "#lib/splits/tabs.ts";
	import { app } from "#lib/app.svelte.ts";

	interface Props {
		tab: ChannelTab;
	}

	const { tab }: Props = $props();

	const channel = $derived(app.channels.get(tab.id));
</script>

{#if channel}
	<img
		class={["tab-avatar size-4 shrink-0 rounded-full", !channel.stream.live && "grayscale"]}
		src={channel.user.avatarUrl}
		alt=""
		width="150"
		height="150"
		draggable="false"
	/>
{/if}

<span class="truncate">{channel?.user.displayName ?? tab.id}</span>
