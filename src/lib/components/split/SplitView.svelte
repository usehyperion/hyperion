<script lang="ts">
	import type { ChannelTab } from "#lib/splits/types.js";

	import { app } from "#lib/app.svelte.js";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconSplits } from "#lib/icons.js";

	import Channel from "../channel/Channel.svelte";

	interface Props {
		tab: ChannelTab;
	}

	const { tab }: Props = $props();

	const channel = $derived(app.channels.get(tab.id));

	// The workspace keeps every tab mounted, but a mounted channel joins, so
	// only the visible one is rendered.
	const visible = $derived(app.splits.stackOf(tab.id)?.active === tab.id);
</script>

<div class="h-full">
	{#if !channel}
		<Empty
			class="split-empty h-full"
			icon={IconSplits}
			title="Empty split"
			description="Drag a tab or channel here, or click a channel to open it."
		/>
	{:else if visible}
		<Channel {channel} />
	{/if}
</div>
