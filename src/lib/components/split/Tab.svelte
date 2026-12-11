<script lang="ts">
	import type { ChannelTab } from "#lib/splits/types.ts";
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

	<span class="truncate">{channel.user.displayName}</span>
{:else}
	<span class="truncate">{tab.title}</span>
{/if}
