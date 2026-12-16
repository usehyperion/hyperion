<script lang="ts">
	import type { Emote } from "#lib/emotes.ts";
	import { settings } from "#lib/settings.ts";

	import EmoteLayers from "./EmoteLayers.svelte";
	import { getEmoteTooltip, hideEmoteTooltip, showEmoteTooltip } from "./EmoteTooltip.svelte";

	interface Props {
		emote: Emote;
		layers?: Emote[];
	}

	const { emote, layers = [] }: Props = $props();

	const tooltip = getEmoteTooltip();

	// Moving between an emote's layers also fires pointerover and pointerout.
	function within(element: Element, target: EventTarget | null) {
		return target instanceof Node && element.contains(target);
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	class="emote inline-grid h-lh grid-rows-[1lh] place-items-center align-top"
	data-provider={emote.provider}
	style:padding-inline="{settings.state['chat.emotes.padding']}px"
	onpointerover={(event) => {
		if (!within(event.currentTarget, event.relatedTarget)) {
			showEmoteTooltip(tooltip, event.currentTarget, { emote, layers });
		}
	}}
	onpointerout={(event) => {
		if (!within(event.currentTarget, event.relatedTarget)) {
			hideEmoteTooltip(tooltip);
		}
	}}
>
	<EmoteLayers {emote} {layers} size="display" />
</span>
