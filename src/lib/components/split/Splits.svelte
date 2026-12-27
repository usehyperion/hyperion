<script lang="ts">
	import type { ButtonGroupItem } from "#lib/components/ui/ButtonGroup.svelte";
	import type { ViewData } from "#lib/splits/tabs.ts";
	import type { Pane } from "#lib/splits/types.ts";
	import { app } from "#lib/app.svelte.ts";
	import ButtonGroup from "#lib/components/ui/ButtonGroup.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconClose, IconSplitDown, IconSplitRight, IconSplits } from "#lib/icons.ts";

	import SplitLayout from "./SplitLayout.svelte";
	import TabContent from "./TabContent.svelte";
	import TabLabel from "./TabLabel.svelte";

	function paneActions(pane: Pane<ViewData>): ButtonGroupItem[] {
		return [
			{
				label: "Split right",
				icon: IconSplitRight,
				onclick: () => app.splits.split("right", pane.id),
			},
			{
				label: "Split down",
				icon: IconSplitDown,
				onclick: () => app.splits.split("down", pane.id),
			},
			{
				label: "Close split",
				icon: IconClose,
				onclick: () => app.splits.closePane(pane.id),
			},
		];
	}
</script>

<SplitLayout controller={app.splits}>
	{#snippet tab(tab)}
		<TabLabel {tab} />
	{/snippet}

	{#snippet content(tab)}
		<TabContent {tab} />
	{/snippet}

	{#snippet actions(pane)}
		<ButtonGroup items={paneActions(pane)} size="sm" aria-label="Pane actions" />
	{/snippet}

	{#snippet empty()}
		<Empty
			class="h-full"
			icon={IconSplits}
			title="Empty split"
			description="Drag a tab or channel here, or click a channel to open it."
		/>
	{/snippet}
</SplitLayout>
