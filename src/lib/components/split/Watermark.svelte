<script lang="ts">
	import type { IDockviewGroupPanel } from "dockview";
	import type { Snippet } from "svelte";

	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconSplits } from "#lib/icons.js";

	interface Props {
		/**
		 * The empty group, or nothing when the layout has no groups.
		 */
		group?: IDockviewGroupPanel;
		empty: Snippet;
	}

	const { group, empty }: Props = $props();
</script>

{#if group}
	<Empty
		class="h-full"
		icon={IconSplits}
		title="Empty split"
		description="Drag a tab or channel here, or click a channel to open it."
	/>
{:else}
	{@render empty()}
{/if}
