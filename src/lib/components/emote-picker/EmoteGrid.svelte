<script lang="ts" module>
	import type { Emote, EmoteGroup, EmoteSet } from "#lib/emotes.ts";

	interface GroupRow {
		readonly type: "group";
		readonly group: EmoteGroup;
		readonly open: boolean;
	}

	interface SetRow {
		readonly type: "set";
		readonly set: EmoteSet;
	}

	interface EmotesRow {
		readonly type: "emotes";
		readonly emotes: Emote[];
	}

	export type EmoteRow = GroupRow | SetRow | EmotesRow;

	interface SizedRow {
		readonly row: EmoteRow;
		readonly height: number;
	}

	const COLUMNS = 9;
	const HEIGHTS = { group: 36, set: 28 };

	export function toEmoteRows(emotes: Emote[]): EmotesRow[] {
		return Array.from({ length: Math.ceil(emotes.length / COLUMNS) }, (_, index) => ({
			type: "emotes",
			emotes: emotes.slice(index * COLUMNS, (index + 1) * COLUMNS),
		}));
	}
</script>

<script lang="ts">
	import type { ClassValue } from "svelte/elements";
	import type { VGridHandle } from "virtua/svelte";
	import { VGrid } from "virtua/svelte";

	import Avatar from "#lib/components/ui/Avatar.svelte";
	import { emoteSources } from "#lib/emotes.ts";
	import { IconAdd, IconIndeterminate } from "#lib/icons.ts";

	interface Props {
		class?: ClassValue;
		rows: EmoteRow[];
		onpick: (name: string) => void;
		ontoggle?: (group: EmoteGroup) => void;
		onscroll?: (rowIndex: number) => void;
	}

	const { class: className, rows, onpick, ontoggle, onscroll }: Props = $props();

	let grid = $state<VGridHandle>();

	// Can not be 0, otherwise virtua anchors the layout to the wrong column and leaves
	// the first few blank until the next scroll.
	let size = $state(48);

	const sized = $derived<SizedRow[]>(
		rows.map((row) => ({ row, height: row.type === "emotes" ? size : HEIGHTS[row.type] })),
	);

	const spans = $derived(
		rows.flatMap((row, rowIndex) =>
			row.type === "emotes" ? [] : [{ rowIndex, colIndex: 0, colSpan: COLUMNS }],
		),
	);

	const sections = $derived(
		rows.flatMap((row, rowIndex) => (row.type === "group" ? [rowIndex] : [])),
	);

	export function scrollToRow(rowIndex: number) {
		grid?.scrollToIndex({ rowIndex });
	}

	function measure() {
		if (grid) {
			size = Math.floor(grid.getViewportWidth() / COLUMNS);
		}
	}

	function toImageSet(emote: Emote) {
		const candidates = emoteSources(emote).map(
			({ url, density }) => `url("${url}") ${density}`,
		);

		return `image-set(${candidates.join(", ")})`;
	}
</script>

<VGrid
	class={className}
	rows={sized}
	rowHeight="height"
	cols={COLUMNS}
	colWidth={size}
	{spans}
	sectionRows={sections}
	onresize={measure}
	onverticalscroll={(offset) => grid && onscroll?.(grid.findRowIndex(offset))}
	bind:this={grid}
>
	{#snippet children({ row }, col)}
		{#if row.type === "group"}
			<button
				class={[
					"flex h-full w-full min-w-0 items-center gap-2 border-b border-line px-3 text-left text-body font-medium text-fg control-focus -outline-offset-2 transition-colors",
					row.open ? "bg-surface-2" : "bg-surface-1 hover:bg-surface-2",
				]}
				type="button"
				aria-expanded={row.open}
				onclick={() => ontoggle?.(row.group)}
			>
				<Avatar
					class="size-5 object-contain"
					src={row.group.owner.avatarUrl}
					alt=""
					decoding="async"
					loading="lazy"
				/>

				<span class="truncate">{row.group.owner.displayName}</span>

				{#if row.open}
					<IconIndeterminate
						class="ml-auto size-3.5 shrink-0 text-fg-muted"
						aria-hidden="true"
					/>
				{:else}
					<IconAdd class="ml-auto size-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
				{/if}
			</button>
		{:else if row.type === "set"}
			<h3 class="flex h-full items-end px-3 pb-1 text-caption font-medium text-fg-muted">
				{row.set.name}
			</h3>
		{:else}
			{const emote = $derived(row.emotes.at(col))}

			{#if emote}
				<button
					class="emote-picker-item size-full p-0.75"
					title={emote.displayName}
					data-provider={emote.provider}
					type="button"
					onclick={() => onpick(emote.displayName)}
				>
					<div
						class="size-full bg-contain bg-center bg-no-repeat"
						style:background-image={toImageSet(emote)}
					></div>
				</button>
			{/if}
		{/if}
	{/snippet}
</VGrid>
