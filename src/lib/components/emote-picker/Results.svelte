<script lang="ts">
	import type { Emote } from "#lib/emotes.ts";
	import Empty from "#lib/components/ui/Empty.svelte";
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
	<Empty class="emote-results-empty" icon={IconNoResults} title="No emotes found" />
{/if}
