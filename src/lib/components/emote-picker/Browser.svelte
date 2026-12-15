<script lang="ts">
	import { onDestroy, tick } from "svelte";

	import type { EmoteGroup } from "#lib/emotes.ts";
	import * as Accordion from "#lib/components/ui/accordion/index.ts";
	import Avatar from "#lib/components/ui/Avatar.svelte";

	import EmoteGrid from "./EmoteGrid.svelte";
	import ProviderRail from "./ProviderRail.svelte";

	interface Props {
		groups: EmoteGroup[];
		channelId: string;
		onpick: (name: string) => void;
	}

	const { groups, channelId, onpick }: Props = $props();

	let activeGroup = $state("");

	let open = $derived(
		groups.filter((group) => group.owner.id === channelId).map((group) => group.id),
	);

	const visibleGroups = new Set<string>();

	const observer = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (entry.isIntersecting) {
				visibleGroups.add(entry.target.id);
			} else {
				visibleGroups.delete(entry.target.id);
			}
		}

		for (const group of groups) {
			if (visibleGroups.has(group.id)) {
				activeGroup = group.id;
				break;
			}
		}
	});

	onDestroy(() => observer.disconnect());

	function observe(element: HTMLElement) {
		observer.observe(element);

		return () => observer.unobserve(element);
	}

	async function scrollToGroup(id: string) {
		if (!open.includes(id)) {
			open = [...open, id];
			await tick();
		}

		document.getElementById(id)?.scrollIntoView();
	}
</script>

<div class="flex min-h-0 flex-1">
	<ProviderRail {groups} activeId={activeGroup} onselect={scrollToGroup} />

	<Accordion.Root
		class="emote-sets min-w-0 flex-1 overflow-y-auto overscroll-none border-l border-line"
		multiple
		bind:value={open}
	>
		{#each groups as group (group.id)}
			<div class="emote-set" id={group.id} {@attach observe}>
				<Accordion.Item value={group.id}>
					<Accordion.Trigger class="h-9" headerClass="sticky top-0 z-10">
						<Avatar
							class="size-5 object-contain"
							src={group.owner.avatarUrl}
							alt=""
							decoding="async"
							loading="lazy"
						/>

						<span class="truncate">{group.owner.displayName}</span>
					</Accordion.Trigger>

					<Accordion.Panel class="flex flex-col gap-3">
						{#each group.sets as set (set.id)}
							<section class="flex flex-col gap-1.5" aria-label={set.name}>
								<h3 class="text-caption font-medium text-fg-muted">{set.name}</h3>

								<div class="grid grid-cols-9 gap-1.5">
									<EmoteGrid emotes={set.emotes} {onpick} />
								</div>
							</section>
						{/each}
					</Accordion.Panel>
				</Accordion.Item>
			</div>
		{/each}
	</Accordion.Root>
</div>
