<script lang="ts">
	import type { ViewTab } from "#lib/splits/tabs.ts";
	import { views } from "#lib/splits/views.ts";

	interface Props {
		tab: ViewTab;
	}

	const { tab }: Props = $props();

	const label = $derived(views.get(tab.data.type)?.label(tab) ?? { title: tab.id });
</script>

{#if label.avatarUrl}
	<img
		class={["tab-avatar size-4 shrink-0 rounded-full", label.dimmed && "grayscale"]}
		src={label.avatarUrl}
		alt=""
		width="150"
		height="150"
		draggable="false"
	/>
{/if}

<span class="truncate">{label.title}</span>
