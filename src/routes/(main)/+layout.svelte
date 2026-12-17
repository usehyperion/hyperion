<script lang="ts">
	import { AutoScroller } from "@dnd-kit/dom";
	import { DragDropProvider, DragOverlay } from "@dnd-kit/svelte";
	import { createHotkey } from "@tanstack/svelte-hotkeys";
	import { onMount, untrack } from "svelte";

	import { app } from "#lib/app.svelte.ts";
	import ChannelIcon from "#lib/components/channel/ChannelIcon.svelte";
	import Sidebar from "#lib/components/Sidebar.svelte";
	import Avatar from "#lib/components/ui/Avatar.svelte";
	import { log } from "#lib/log.ts";
	import { badgeProviders, emoteProviders } from "#lib/plugins/registry.ts";
	import { dialogs, openDialog } from "#lib/shell/dialog.ts";
	import { updater } from "#lib/shell/updater.svelte.ts";
	import { onDragStart, onDragOver, onDragMove, onDragEnd } from "#lib/splits/events.ts";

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

<DragDropProvider
	plugins={(defaults) => [
		...defaults,
		AutoScroller.configure({
			threshold: { x: 0, y: 0 },
		}),
	]}
	{onDragStart}
	{onDragOver}
	{onDragMove}
	{onDragEnd}
>
	<div class="flex grow overflow-hidden">
		{#if app.user}
			<Sidebar />
		{/if}

		<main class={["grow overflow-hidden bg-surface-1", app.user && "border-l"]}>
			{@render children()}
		</main>
	</div>

	<DragOverlay>
		{#snippet children(source)}
			{const channel = $derived(app.channels.get(source.data.id))}
			{const isTab = $derived(source.type === "tab")}

			{#if channel}
				{#if isTab}
					<div
						class="mx-auto flex max-w-max items-center gap-2 rounded bg-surface-0 px-2 py-1"
					>
						<Avatar
							class={["size-6", !channel.stream.live && "grayscale"]}
							src={channel.user.avatarUrl}
							alt={channel.user.displayName}
							width="150"
							height="150"
						/>

						<span class="text-body font-medium">{channel.user.displayName}</span>
					</div>
				{:else}
					<div class="flex items-center gap-2">
						<ChannelIcon {channel} />
					</div>
				{/if}
			{/if}
		{/snippet}
	</DragOverlay>
</DragDropProvider>
