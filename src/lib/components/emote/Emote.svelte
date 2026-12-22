<script lang="ts">
	import type { Emote } from "#lib/emotes.ts";
	import { hoverTooltip } from "#lib/components/ui/hover-tooltip.ts";
	import { settings } from "#lib/settings.ts";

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
	class="emote inline-grid h-lh grid-rows-[1lh] place-items-center align-top"
	data-provider={emote.provider}
	style:padding-inline="{settings.state['chat.emotes.padding']}px"
	{@attach hoverTooltip(tooltip, { emote, layers })}
>
	<EmoteLayers {emote} {layers} size="display" />
</span>
