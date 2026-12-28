<script lang="ts">
	import { createHotkey, createHotkeys } from "@tanstack/svelte-hotkeys";
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";
	import { tick } from "svelte";

	import type { SplitDirection } from "#lib/splits/types.ts";
	import { app } from "#lib/app.svelte.ts";
	import Splits from "#lib/components/split/Splits.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconChat } from "#lib/icons.ts";
	import { dialogController, dialogs } from "#lib/shell/dialog.ts";

	createHotkey("Mod+T", () => app.splits.split("right"));

	createHotkey("Mod+W", () => {
		const pane = app.splits.focused;

		if (pane?.active) {
			app.splits.closeTab(pane.active);
		} else if (pane) {
			app.splits.closePane(pane.id);
		}

		void focusInput();
	});

	createHotkeys([
		{ hotkey: "Control+Tab", callback: () => cycle(1) },
		{ hotkey: "Control+Shift+Tab", callback: () => cycle(-1) },
	]);

	createHotkeys([
		{ hotkey: "Mod+Alt+ArrowUp", callback: () => navigate("up") },
		{ hotkey: "Mod+Alt+ArrowDown", callback: () => navigate("down") },
		{ hotkey: "Mod+Alt+ArrowLeft", callback: () => navigate("left") },
		{ hotkey: "Mod+Alt+ArrowRight", callback: () => navigate("right") },
	]);

	function cycle(offset: number) {
		app.splits.cycle(offset);
		void focusInput();
	}

	function navigate(direction: SplitDirection) {
		if (app.splits.navigate(direction)) {
			void focusInput();
		}
	}

	async function focusInput() {
		await tick();
		app.focused?.chat.input?.focus();
	}
</script>

<div class="h-full">
	{#if app.splits.panes.length}
		<Splits />
	{:else}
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
	{/if}
</div>
