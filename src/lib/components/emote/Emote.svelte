<script lang="ts">
	import type { Emote } from "#lib/emotes.ts";
	import { hoverTooltip } from "#lib/components/ui/hover-tooltip.ts";

	import EmoteLayers from "./EmoteLayers.svelte";
	import { getEmoteTooltip } from "./EmoteTooltip.svelte";

	interface Props {
		emote: Emote;
		layers?: Emote[];
	}

	const { emote, layers = [] }: Props = $props();

	const tooltip = getEmoteTooltip();
</script>

<span
	class="emote inline-grid h-lh grid-rows-[1lh] place-items-center px-(--emote-padding) align-top"
	data-provider={emote.provider}
	{@attach hoverTooltip(tooltip, { emote, layers })}
>
	<EmoteLayers {emote} {layers} size="display" />
</span>
