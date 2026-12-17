<script lang="ts">
	import type { Emote } from "#lib/emotes.ts";
	import { IconNoResults } from "#lib/icons.ts";

	import EmoteGrid, { toEmoteRows } from "./EmoteGrid.svelte";

	interface Props {
		emotes: Emote[];
		onpick: (name: string) => void;
	}

	const { emotes, onpick }: Props = $props();

	const rows = $derived(toEmoteRows(emotes));
</script>

{#if emotes.length}
	<EmoteGrid class="emote-results min-h-0 flex-1" {rows} {onpick} />
{:else}
	<div
		class="emote-results-empty flex h-full flex-col items-center justify-center p-4 text-center text-body text-fg-muted"
	>
		<IconNoResults class="mb-2 size-6" />
		No emotes found.
	</div>
{/if}
