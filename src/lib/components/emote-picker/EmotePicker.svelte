<script lang="ts">
	import TwitchIcon from "~icons/logos/twitch";

	import type { Emote, EmoteGroup } from "#lib/emotes.ts";
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import { emoteContent } from "#lib/chat/tokens.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import InputGroup from "#lib/components/ui/InputGroup.svelte";
	import Popover from "#lib/components/ui/Popover.svelte";
	import * as Tabs from "#lib/components/ui/tabs/index.ts";
	import { globalSetMeta, groupEmoteSets, toProviderSets } from "#lib/emotes.ts";
	import { IconEmotes, IconSearch } from "#lib/icons.ts";
	import { emoteProviders } from "#lib/plugins/registry.ts";

	import Browser from "./Browser.svelte";
	import Results from "./Results.svelte";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();

	const tabs = $derived([
		{ provider: "Twitch", icon: TwitchIcon },
		...emoteProviders.values().map((p) => ({ provider: p.name, icon: p.icon })),
	]);

	let query = $state("");
	let activeProvider = $state("Twitch");

	const providerGroups = $derived.by(() => {
		const sets = [
			...toProviderSets(channel.emotes.values(), (provider) => ({
				id: `${provider.name}:${channel.id}`,
				name: "Channel",
				owner: channel.user,
				global: false,
			})),
			...(app.user?.emoteSets.values() ?? []),
			...toProviderSets(app.emotes.values(), globalSetMeta),
		];

		const grouped: Partial<Record<string, EmoteGroup[]>> = {};

		for (const [provider, list] of Map.groupBy(sets, (set) => set.provider)) {
			grouped[provider] = groupEmoteSets(list);
		}

		grouped.Twitch?.sort((a, b) => a.owner.displayName.localeCompare(b.owner.displayName));

		return grouped;
	});

	const activeSets = $derived(
		providerGroups[activeProvider]?.flatMap((group) => group.sets) ?? [],
	);

	const results = $derived.by<Emote[]>(() => {
		if (!query) {
			return [];
		}

		const needle = query.toLowerCase();
		const matches = new Map<string, Emote>();

		for (const set of activeSets) {
			for (const emote of set.emotes) {
				if (emote.displayName.toLowerCase().includes(needle)) {
					matches.set(`${emote.displayName}:${emote.id}`, emote);
				}
			}
		}

		return [...matches.values()];
	});

	function appendEmote(name: string) {
		const { input, value } = channel.chat;

		if (!input) {
			return;
		}

		const token = emoteContent(name);
		const spaced = !value || /\s$/.test(value);

		input.insert(spaced ? [token, " "] : [" ", token, " "], { at: "end" });
	}
</script>

<Popover
	class="emote-picker flex h-100 w-120 flex-col overflow-hidden p-0"
	side="top"
	align="end"
	container={document.body}
	aria-label="Emote picker"
>
	{#snippet trigger(props)}
		<Button
			{...props}
			class="[&_svg:not([class*=\'size-\'])]:size-4"
			size="icon"
			variant="ghost"
			disabled={channel.banned}
			aria-label="Toggle emote picker"
		>
			<IconEmotes />
		</Button>
	{/snippet}

	<Tabs.Root
		class="flex min-h-0 flex-1 flex-col gap-0"
		bind:value={
			() => activeProvider,
			(value) => {
				if (value) activeProvider = value;
			}
		}
	>
		<div class="emote-picker-header flex shrink-0 flex-col gap-2 border-b border-line p-2">
			<Tabs.List aria-label="Emote provider">
				{#each tabs as tab (tab.provider)}
					<Tabs.Tab
						value={tab.provider}
						disabled={!providerGroups[tab.provider]?.length}
						aria-label={tab.provider}
						title={tab.provider}
					>
						<tab.icon class="fill-current" aria-hidden="true" />
					</Tabs.Tab>
				{/each}
			</Tabs.List>

			<InputGroup
				type="search"
				clearable
				clearLabel="Clear search"
				placeholder="Search emotes"
				aria-label="Search emotes"
				bind:value={query}
			>
				{#snippet start()}<IconSearch />{/snippet}
			</InputGroup>
		</div>

		{#each tabs as tab (tab.provider)}
			<Tabs.Panel class="flex min-h-0 flex-1 flex-col rounded-none" value={tab.provider}>
				{#if query}
					<Results emotes={results} onpick={appendEmote} />
				{:else}
					<Browser
						groups={providerGroups[tab.provider] ?? []}
						channelId={channel.id}
						onpick={appendEmote}
					/>
				{/if}
			</Tabs.Panel>
		{/each}
	</Tabs.Root>
</Popover>
