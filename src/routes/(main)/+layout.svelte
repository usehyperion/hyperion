<script lang="ts">
	import { createHotkey } from "@tanstack/svelte-hotkeys";
	import { onMount, untrack } from "svelte";

	import { app } from "#lib/app.svelte.ts";
	import Sidebar from "#lib/components/Sidebar.svelte";
	import { log } from "#lib/log.ts";
	import { badgeProviders, emoteProviders } from "#lib/plugins/registry.ts";
	import { dialogs, openDialog } from "#lib/shell/dialog.ts";
	import { updater } from "#lib/shell/updater.svelte.ts";

	const { children } = $props();

	const STREAM_REFRESH_INTERVAL = 5 * 60 * 1000;

	onMount(() => {
		void app.connect();
		void updater.check();

		const id = setInterval(() => {
			app.channels.refreshStreams().catch(log.swallow("Failed to refresh streams"));
		}, STREAM_REFRESH_INTERVAL);

		return () => clearInterval(id);
	});

	$effect(() => {
		// Load or remove emotes and badges as providers are registered,
		// unregistered, enabled, or disabled.
		for (const provider of emoteProviders.values()) {
			provider.enabled();
		}

		for (const provider of badgeProviders.values()) {
			provider.enabled();
		}

		untrack(() => {
			void app.emotes.fetch();
			void app.badges.fetch();
			void app.user?.loadEmoteSets();

			for (const channel of app.channels.values()) {
				if (channel.joined) {
					void channel.emotes.fetch();
				}
			}
		});
	});

	createHotkey("Mod+,", () => openDialog(dialogs.settings));
</script>

<div class="flex grow overflow-hidden">
	{#if app.user}
		<Sidebar />
	{/if}

	<main class={["grow overflow-hidden bg-surface-1", app.user && "border-l"]}>
		{@render children()}
	</main>
</div>
