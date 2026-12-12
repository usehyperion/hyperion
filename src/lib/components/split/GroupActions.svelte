<script lang="ts">
	import type { IDockviewGroupPanel } from "dockview";

	import { app } from "#lib/app.svelte.js";
	import { buttonVariants } from "#lib/components/ui/Button.svelte";
	import { IconClose, IconSplitDown, IconSplitRight } from "#lib/icons.js";

	interface Props {
		group: IDockviewGroupPanel;
	}

	const { group }: Props = $props();

	const action = buttonVariants({ variant: "ghost", size: "icon-sm" });
</script>

<button
	class={action}
	type="button"
	title="Split right"
	aria-label="Split right"
	onclick={() => app.splits.split(group.id, "right")}
>
	<IconSplitRight aria-hidden="true" />
</button>

<button
	class={action}
	type="button"
	title="Split down"
	aria-label="Split down"
	onclick={() => app.splits.split(group.id, "down")}
>
	<IconSplitDown aria-hidden="true" />
</button>

<span class="split-actions-divider" aria-hidden="true"></span>

<button
	class={action}
	type="button"
	title="Close split"
	aria-label="Close split"
	onclick={() => app.closeGroup(group.id)}
>
	<IconClose aria-hidden="true" />
</button>
