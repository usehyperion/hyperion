<script lang="ts">
	import { untrack } from "svelte";

	import type { ChannelTab } from "#lib/splits/tabs.ts";
	import { app } from "#lib/app.svelte.ts";
	import Channel from "#lib/components/channel/Channel.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconChannels } from "#lib/icons.ts";

	interface Props {
		tab: ChannelTab;
	}

	const { tab }: Props = $props();

	const channel = $derived(app.channels.get(untrack(() => tab.id)));
</script>

{#if channel}
	<Channel {channel} />
{:else}
	<Empty
		class="h-full"
		icon={IconChannels}
		title="Channel unavailable"
		description="You may no longer follow this channel."
	/>
{/if}
