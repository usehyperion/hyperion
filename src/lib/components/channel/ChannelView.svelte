<script lang="ts">
	import type { ViewProps } from "#lib/splits/views.ts";
	import { app } from "#lib/app.svelte.ts";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconChannels } from "#lib/icons.ts";

	import Channel from "./Channel.svelte";

	const { tab }: ViewProps = $props();

	// Capturing the id avoids reading the tab after it's gone while this view is being torn down.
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
