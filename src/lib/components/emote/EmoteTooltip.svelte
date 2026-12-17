<script lang="ts" module>
	import type { TooltipController } from "@ui-sdk/svelte/tooltip";
	import { createTooltipController } from "@ui-sdk/svelte/tooltip";
	import { createContext } from "svelte";

	import type { Emote } from "#lib/emotes.ts";

	export interface EmotePayload {
		emote: Emote;
		layers: Emote[];
	}

	export const [getEmoteTooltip, setEmoteTooltip] =
		createContext<TooltipController<EmotePayload>>();

	export function provideEmoteTooltip() {
		return setEmoteTooltip(createTooltipController<EmotePayload>());
	}

	const DELAY = 300;

	let openTimer: ReturnType<typeof setTimeout> | undefined;
	let warmUntil = 0;

	export function showEmoteTooltip(
		controller: TooltipController<EmotePayload>,
		anchor: Element,
		payload: EmotePayload,
	) {
		clearTimeout(openTimer);

		function open() {
			void controller.open({ payload, anchor });
		}

		if (performance.now() < warmUntil) {
			open();
		} else {
			openTimer = setTimeout(open, DELAY);
		}
	}

	export function hideEmoteTooltip(controller: TooltipController<EmotePayload>) {
		clearTimeout(openTimer);

		if (controller.close()) {
			warmUntil = performance.now() + DELAY;
		}
	}
</script>

<script lang="ts">
	import type { TooltipContentState } from "@ui-sdk/svelte/tooltip";
	import { Tooltip, TooltipContent } from "@ui-sdk/svelte/tooltip";

	import { tooltipContentClass } from "#lib/components/ui/Tooltip.svelte";
	import { emoteSrcset, providerIcon } from "#lib/emotes.ts";
	import { cn } from "#lib/util/styles.ts";

	import EmoteLayers from "./EmoteLayers.svelte";

	interface Props {
		controller: TooltipController<EmotePayload>;
	}

	const { controller }: Props = $props();
</script>

<!-- Mounted once per window: every emote opens this one tooltip through its controller. -->
<Tooltip {controller}>
	<TooltipContent
		class={cn(tooltipContentClass, "max-w-40 rounded-control p-0")}
		sideOffset={6}
		collisionPadding={6}
	>
		{#snippet children(state: TooltipContentState<EmotePayload>)}
			{#if state.payload}
				{@render details(state.payload)}
			{/if}
		{/snippet}
	</TooltipContent>
</Tooltip>

{#snippet details({ emote, layers }: EmotePayload)}
	{const ProviderIcon = $derived(providerIcon(emote.provider))}

	<div class="flex items-center justify-center p-2">
		<div class="inline-grid">
			<EmoteLayers {emote} {layers} size="natural" class="max-h-16 max-w-full" />
		</div>
	</div>

	<div class="space-y-0.5 px-2 pb-2">
		<p class="leading-tight font-semibold wrap-anywhere">{emote.displayName}</p>

		{#if emote.alias}
			<p class="wrap-anywhere text-fg-muted">
				Alias of <span class="font-medium text-fg">{emote.name}</span>
			</p>
		{/if}

		<div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-fg-muted">
			<span class="flex items-center gap-1">
				{#if ProviderIcon}<ProviderIcon class="size-3" />{/if}
				{emote.provider}
			</span>

			<span class="tabular-nums">&bullet; {emote.width}&times;{emote.height}</span>

			{#if emote.zeroWidth}
				<span class="rounded-xs bg-surface-2 px-1 py-px text-caption text-fg-muted">
					Zero-width
				</span>
			{/if}
		</div>
	</div>

	{#if layers.length}
		<div class="space-y-1 border-t border-line px-2 py-1.5">
			<p class="section-label">
				{layers.length === 1 ? "Modifier" : "Modifiers"}
			</p>

			{#each layers as layer (`${layer.provider}:${layer.id}`)}
				{const LayerIcon = $derived(providerIcon(layer.provider))}

				<div class="flex items-center gap-1.5">
					<img
						class="size-4 shrink-0 object-contain"
						srcset={emoteSrcset(layer).join(", ")}
						alt={layer.displayName}
						width={layer.displayWidth}
						height={layer.displayHeight}
						decoding="async"
					/>

					<span class="truncate">{layer.displayName}</span>

					<LayerIcon class="size-3 shrink-0 opacity-60" />
				</div>
			{/each}
		</div>
	{/if}
{/snippet}
