<script lang="ts">
	import type { DockviewPanelApi } from "dockview";

	import { app } from "#lib/app.svelte.ts";
	import Channel from "#lib/components/channel/Channel.svelte";

	interface Props {
		api: DockviewPanelApi;
	}

	const { api }: Props = $props();

	const channel = $derived(app.channels.get(api.id));

	// Hidden tabs stay mounted, but a mounted channel joins, so only the visible
	// one is rendered.
	let visible = $state(false);

	$effect(() => {
		visible = api.isVisible;

		const subscription = api.onDidVisibilityChange((event) => {
			visible = event.isVisible;
		});

		return () => subscription.dispose();
	});
</script>

{#if channel && visible}
	{#key channel.id}
		<Channel {channel} />
	{/key}
{/if}
