<script lang="ts">
	import type { EmoteGroup } from "#lib/emotes.ts";
	import Avatar from "#lib/components/ui/Avatar.svelte";

	interface Props {
		groups: EmoteGroup[];
		activeId: string;
		onselect: (id: string) => void;
	}

	const { groups, activeId, onselect }: Props = $props();
</script>

<div class="emote-set-rail flex flex-col gap-3 overflow-y-auto p-2">
	{#each groups as group (group.id)}
		<button
			class="emote-set-button group rounded-full"
			type="button"
			data-active={activeId === group.id || undefined}
			onclick={() => onselect(group.id)}
		>
			<Avatar
				class={["size-7 object-contain", activeId === group.id && "outline-1 outline-fg"]}
				src={group.owner.avatarUrl}
				alt={group.owner.displayName}
				decoding="async"
				loading="lazy"
			/>
		</button>
	{/each}
</div>
