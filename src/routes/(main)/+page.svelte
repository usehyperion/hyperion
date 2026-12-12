<script lang="ts">
	import { createHotkey, createHotkeys } from "@tanstack/svelte-hotkeys";
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";
	import { onMount } from "svelte";

	import type { SplitDirection } from "#lib/splits/types.js";

	import { app } from "#lib/app.svelte.js";
	import Splits from "#lib/components/split/Splits.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconChat, IconLoading } from "#lib/icons.js";
	import { dialogController, dialogs } from "#lib/shell/dialog.js";

	let loading = $state(true);

	onMount(async () => {
		await app.user?.loadEmoteSets();

		loading = false;
	});

	createHotkey("Mod+T", () => {
		app.splits.split(app.splits.focused?.id, "right");
	});

	createHotkey("Mod+W", async () => {
		const active = app.splits.focused?.active;

		if (active) {
			await app.closeTab(active);
		}
	});

	createHotkeys([
		{ hotkey: "Mod+Tab", callback: () => navigateTabs(1) },
		{ hotkey: "Mod+Shift+Tab", callback: () => navigateTabs(-1) },
	]);

	createHotkeys([
		{ hotkey: "Mod+ArrowUp", callback: () => navigateSplit("up") },
		{ hotkey: "Mod+ArrowDown", callback: () => navigateSplit("down") },
		{ hotkey: "Mod+ArrowLeft", callback: () => navigateSplit("left") },
		{ hotkey: "Mod+ArrowRight", callback: () => navigateSplit("right") },
	]);

	async function navigateTabs(offset: 1 | -1) {
		const group = app.splits.focused;
		if (!group?.active || group.tabs.length < 2) return;

		const index = group.tabs.indexOf(group.active);
		if (index === -1) return;

		const next = group.tabs[(index + offset + group.tabs.length) % group.tabs.length];

		if (next) {
			await app.activate(next);
		}
	}

	function navigateSplit(direction: SplitDirection) {
		if (app.splits.navigate(direction)) {
			app.focused?.chat.input?.focus();
		}
	}
</script>

<div class="h-full">
	{#if loading}
		<div class="flex size-full flex-col items-center justify-center">
			<IconLoading class="size-6 animate-spin" />
			<span class="mt-2 text-title font-medium">Loading</span>
		</div>
	{:else}
		<Splits>
			{#snippet empty()}
				<Empty
					class="home-empty h-full"
					icon={IconChat}
					title="No channel selected"
					description="Select a channel from your following list or search for a channel to start chatting."
				>
					<DialogTrigger controller={dialogController(dialogs.join)}>
						{#snippet render({ props })}
							<Button {...props}>Search channels</Button>
						{/snippet}
					</DialogTrigger>
				</Empty>
			{/snippet}
		</Splits>
	{/if}
</div>
