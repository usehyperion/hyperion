<script lang="ts">
	import { tick } from "svelte";

	import type { EmoteGroup } from "#lib/emotes.ts";

	import type { EmoteRow } from "./EmoteGrid.svelte";
	import EmoteGrid, { toEmoteRows } from "./EmoteGrid.svelte";
	import ProviderRail from "./ProviderRail.svelte";

	interface Props {
		groups: EmoteGroup[];
		channelId: string;
		onpick: (name: string) => void;
	}

	const { groups, channelId, onpick }: Props = $props();

	let grid = $state<EmoteGrid>();
	let topRow = $state(0);

	let open = $derived(
		groups.filter((group) => group.owner.id === channelId).map((group) => group.id),
	);

	const rows = $derived.by(() => {
		const result: EmoteRow[] = [];

		for (const group of groups) {
			const isOpen = open.includes(group.id);

			result.push({ type: "group", group, open: isOpen });

			if (!isOpen) {
				continue;
			}

			for (const set of group.sets) {
				result.push({ type: "set", set }, ...toEmoteRows(set.emotes));
			}
		}

		return result;
	});

	const activeGroup = $derived.by(() => {
		const row = rows.findLast((row, index) => index <= topRow && row.type === "group");

		return row?.type === "group" ? row.group.id : "";
	});

	function toggle(group: EmoteGroup) {
		open = open.includes(group.id) ? open.filter((id) => id !== group.id) : [...open, group.id];
	}

	async function scrollToGroup(id: string) {
		if (!open.includes(id)) {
			open = [...open, id];
			await tick();
		}

		grid?.scrollToRow(rows.findIndex((row) => row.type === "group" && row.group.id === id));
	}
</script>

<div class="flex min-h-0 flex-1">
	<ProviderRail {groups} activeId={activeGroup} onselect={scrollToGroup} />

	<EmoteGrid
		class="emote-sets min-w-0 flex-1 overscroll-none border-l border-line"
		{rows}
		{onpick}
		ontoggle={toggle}
		onscroll={(index) => (topRow = index)}
		bind:this={grid}
	/>
</div>
