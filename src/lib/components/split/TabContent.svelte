<script lang="ts">
	import type { ChannelTab } from "#lib/splits/tabs.ts";
	import { app } from "#lib/app.svelte.ts";
	import Channel from "#lib/components/channel/Channel.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconChannels } from "#lib/icons.ts";

	interface Props {
		tab: ChannelTab;
	}

	const { tab }: Props = $props();

	// Capturing the id avoids reading the tab after it's gone while this is being torn down.
	// svelte-ignore state_referenced_locally
	const { id } = tab;

	const channel = $derived(app.channels.get(id));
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
