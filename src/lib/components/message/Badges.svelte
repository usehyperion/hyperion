<script lang="ts">
	import type { Badge } from "#lib/models/badge.ts";
	import { getHintTooltip } from "#lib/components/ui/HintTooltip.svelte";
	import { hoverTooltip } from "#lib/components/ui/hover-tooltip.ts";

	interface Props {
		badges: Badge[];
	}

	const { badges }: Props = $props();

	const tooltip = getHintTooltip();
</script>

{#if badges.length}
	<span class="badges">
		{#each badges as badge, i (badge.id)}
			<img
				class={[
					"badge inline-block align-middle",
					badge.color && "rounded-xs",
					i < badges.length - 1 && "me-0.5",
				]}
				src={badge.imageUrl}
				alt={badge.description}
				width="18"
				height="18"
				style:background-color={badge.color}
				{@attach hoverTooltip(tooltip, badge.title)}
			/>
		{/each}
	</span>
{/if}
