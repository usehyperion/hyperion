<script lang="ts">
	import type { ViewTab } from "#lib/splits/tabs.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconError, IconSplits } from "#lib/icons.ts";
	import { log } from "#lib/log.ts";
	import { views } from "#lib/splits/views.ts";

	interface Props {
		tab: ViewTab;
	}

	const { tab }: Props = $props();

	const view = $derived(views.get(tab.data.type));
</script>

{#if view}
	<svelte:boundary onerror={(error) => log.error(`The "${tab.data.type}" view crashed`, error)}>
		<view.component {tab} />

		{#snippet failed(_error, reset)}
			<Empty
				class="h-full"
				icon={IconError}
				title="This tab crashed"
				description="Something went wrong while showing its content."
			>
				<Button onclick={reset}>Try again</Button>
			</Empty>
		{/snippet}
	</svelte:boundary>
{:else}
	<Empty
		class="h-full"
		icon={IconSplits}
		title="Nothing to show"
		description="This tab comes from a plugin that isn't enabled."
	/>
{/if}
