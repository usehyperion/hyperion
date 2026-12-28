<script lang="ts">
	import type { EmbedProps } from "@usehyperion/plugin";

	import type { EmoteEmbedData } from "../types";
	import HiddenIcon from "./HiddenIcon.svelte";

	const { url, data, ui }: EmbedProps<EmoteEmbedData> = $props();

	let blurred = $state(true);
</script>

{#await data.fetch(data.id)}
	<div
		class="embed h-20 w-full max-w-100 rounded-panel border bg-surface-1"
		data-type="emote"
	></div>
{:then emote}
	{#if emote}
		<ui.EmbedCard href={url.href} label={emote.displayName} type="emote">
			{#snippet media()}
				<div class="flex h-full w-19 items-center justify-center bg-tint p-1.5">
					<img
						class="max-h-full w-auto"
						srcset={emote.srcset.join(", ")}
						alt={emote.displayName}
						decoding="async"
					/>
				</div>

				{#if !emote.listed && blurred}
					<button
						class="absolute inset-0 z-20 grid place-items-center backdrop-blur-lg
							transition-colors hover:bg-tint"
						aria-label="Click to reveal unlisted emote"
						onclick={() => (blurred = false)}
					>
						<HiddenIcon class="size-5 text-fg-muted" />
					</button>
				{/if}
			{/snippet}

			<div class="flex min-w-0 items-center gap-1.5">
				<span class="truncate font-medium" title={emote.displayName}>
					{emote.displayName}
				</span>

				{#if !emote.listed}
					<span
						class="shrink-0 rounded-sm bg-danger/12 px-1 py-px text-caption
							font-medium tracking-wide text-danger uppercase"
					>
						unlisted
					</span>
				{/if}
			</div>

			<div class="flex items-center gap-1.5 text-detail text-fg-muted">
				<span class="truncate">by {emote.owner ?? "Unknown"}</span>
			</div>
		</ui.EmbedCard>
	{/if}
{/await}
