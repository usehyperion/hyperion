<script lang="ts">
	import { TooltipTrigger } from "@ui-sdk/svelte/tooltip";

	import type { Emote } from "#lib/emotes.js";

	import { settings } from "#lib/settings.js";

	import EmoteLayers from "./EmoteLayers.svelte";
	import { getEmoteTooltip } from "./EmoteTooltip.svelte";

	interface Props {
		emote: Emote;
		layers?: Emote[];
	}

	const { emote, layers = [] }: Props = $props();

	const tooltip = getEmoteTooltip();
	const payload = $derived({ emote, layers });
</script>

<TooltipTrigger controller={tooltip} {payload}>
	{#snippet render({ props })}
		<!-- Exactly one line tall to fit within a row's height; taller emotes
		overflow evenly into the surrounding padding. -->
		<button
			class="emote inline-grid h-lh grid-rows-[1lh] place-items-center align-top"
			type="button"
			data-provider={emote.provider}
			style:padding-inline="{settings.state['chat.emotes.padding']}px"
			{...props}
		>
			<EmoteLayers {emote} {layers} size="display" />
		</button>
	{/snippet}
</TooltipTrigger>
