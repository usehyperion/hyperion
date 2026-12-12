<script lang="ts">
	import { Resizable, ResizableHandle, ResizablePanel } from "@ui-sdk/svelte/resizable";

	import type { SplitNode } from "#lib/splits/types.js";

	import { app } from "#lib/app.svelte.js";
	import { isLeaf } from "#lib/splits/tree.js";

	import Self from "./SplitNode.svelte";
	import SplitView from "./SplitView.svelte";

	interface Props {
		node: SplitNode;
	}

	const { node }: Props = $props();
</script>

{#if isLeaf(node)}
	<SplitView pane={node} />
{:else}
	<Resizable
		class="size-full"
		orientation={node.axis}
		onLayoutCommit={(layout) => app.splits.resize(node.id, layout)}
	>
		<ResizablePanel defaultSize={node.before.size} minSize={10}>
			<Self node={node.before} />
		</ResizablePanel>

		<ResizableHandle
			class="split-resizer bg-surface-2 transition-colors data-dragging:bg-accent data-hovering:bg-accent horizontal:w-1 vertical:h-1"
			aria-label="Resize split"
		/>

		<ResizablePanel defaultSize={node.after.size} minSize={10}>
			<Self node={node.after} />
		</ResizablePanel>
	</Resizable>
{/if}
