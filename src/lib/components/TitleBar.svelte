<script lang="ts">
	import type { UnlistenFn } from "@tauri-apps/api/event";
	import type { HTMLButtonAttributes } from "svelte/elements";
	import { getCurrentWindow } from "@tauri-apps/api/window";
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";
	import { onDestroy, onMount } from "svelte";

	import { resolve } from "$app/paths";

	import { app } from "#lib/app.svelte.ts";
	import { IconSearch, IconSettings, IconSidebar, IconUpdate, IconWhispers } from "#lib/icons.ts";
	import { dialogController, dialogs } from "#lib/shell/dialog.ts";
	import { useSidebar } from "#lib/shell/sidebar.svelte.ts";
	import { updater } from "#lib/shell/updater.svelte.ts";
	import { platform } from "#lib/util/index.ts";

	import JoinDialog from "./JoinDialog.svelte";
	import SettingsDialog from "./settings/SettingsDialog.svelte";
	import Button from "./ui/Button.svelte";
	import Link from "./ui/Link.svelte";
	import Tooltip from "./ui/Tooltip.svelte";

	type ControlType = "minimize" | "maximize" | "close";

	const sidebar = useSidebar();
	const currentWindow = getCurrentWindow();

	let unlisten: UnlistenFn | undefined;

	let maximized = $state(false);
	let fullscreen = $state(false);

	let barWidth = $state(0);
	let brandWidth = $state(0);
	let actionsWidth = $state(0);
	let centeredWidth = $state(0);

	const compact = $derived(
		barWidth > 0 && barWidth < centeredWidth + 2 * Math.max(brandWidth, actionsWidth),
	);

	const hasUnread = $derived(Boolean(app.user?.unreadWhispers));

	const label = $derived(
		updater.failed
			? `Couldn't update to v${updater.update?.version}, click to try again`
			: `Restart to update to v${updater.update?.version}`,
	);

	onMount(async () => {
		maximized = await currentWindow.isMaximized();
		fullscreen = await currentWindow.isFullscreen();

		unlisten = await currentWindow.onResized(async () => {
			maximized = await currentWindow.isMaximized();
			fullscreen = await currentWindow.isFullscreen();
		});
	});

	onDestroy(() => unlisten?.());

	function measureCenter(width: number) {
		if (!compact) {
			centeredWidth = width;
		}
	}
</script>

<div
	class={[
		"title-bar relative grid min-h-title-bar w-full shrink-0 items-center border-b",
		compact ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[1fr_auto_1fr]",
	]}
	data-compact={compact || undefined}
	data-tauri-drag-region
	bind:clientWidth={barWidth}
>
	<div
		class={[
			"title-bar-brand col-start-1 flex items-center justify-self-start text-fg-muted",
			platform === "macos" && (fullscreen ? "pl-3" : "pl-20"),
			["windows", "linux"].includes(platform) && "pl-3",
		]}
		data-tauri-drag-region
		bind:clientWidth={brandWidth}
	>
		<a title="Home" href={resolve("/(main)")} draggable="false">
			<img class="size-4" src="/logo.svg" alt="Hyperion logo" draggable="false" />
		</a>
	</div>

	{#if app.user}
		<div
			class={[
				"col-start-2 flex items-center gap-1.5 px-1.5",
				compact ? "min-w-0" : "w-max justify-self-center",
			]}
			data-tauri-drag-region
			bind:clientWidth={null, measureCenter}
		>
			<Button
				class="relative size-min p-1 text-fg-muted"
				size="icon"
				variant="ghost"
				onclick={() => sidebar.toggle()}
				aria-label="Toggle sidebar"
			>
				<IconSidebar />
			</Button>

			<DialogTrigger
				class={[
					"channel-search flex items-center justify-center gap-2 rounded-md bg-surface-1 px-2 py-1 text-detail text-fg-muted ring-1 ring-line transition-[background-color,scale] hover:bg-surface-3 active:scale-[0.96]",
					compact ? "min-w-0 flex-1" : "w-64 shrink-0",
				]}
				controller={dialogController(dialogs.join)}
			>
				<IconSearch class="shrink-0" />
				<span class="truncate">Search channels</span>
			</DialogTrigger>

			<JoinDialog />

			<Link
				class="relative size-min p-1 text-fg-muted"
				href={resolve("whispers")}
				size="icon"
				variant="ghost"
				aria-label={hasUnread ? "Go to whispers (unread)" : "Go to whispers"}
			>
				<IconWhispers />

				{#if hasUnread}
					<span class="pointer-events-none absolute top-0.5 right-0.5 flex size-1.5">
						<span
							class="status-dot absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-75 motion-reduce:hidden"
						></span>
						<span
							class="status-dot relative inline-flex size-1.5 rounded-full bg-danger"
						></span>
					</span>
				{/if}
			</Link>
		</div>
	{/if}

	<div
		class="col-start-3 flex items-center justify-end justify-self-end"
		data-tauri-drag-region
		bind:clientWidth={actionsWidth}
	>
		<div class="flex items-center gap-1.5 pr-3">
			{#if updater.ready}
				<Tooltip>
					{#snippet trigger(props)}
						<Button
							{...props}
							class="update-button size-min p-1 text-success"
							size="icon"
							variant="ghost"
							aria-label={label}
							onclick={() => updater.restart()}
						>
							<IconUpdate />
						</Button>
					{/snippet}

					{label}
				</Tooltip>
			{/if}

			<DialogTrigger controller={dialogController(dialogs.settings)}>
				{#snippet render({ props })}
					<Button
						{...props}
						class="size-min p-1 text-fg-muted"
						size="icon"
						variant="ghost"
						aria-label="Open settings"
					>
						<IconSettings />
					</Button>
				{/snippet}
			</DialogTrigger>
		</div>

		{#if platform === "windows"}
			<div class="window-controls flex">
				{@render control("minimize", {
					onclick: () => currentWindow.minimize(),
				})}

				{@render control("maximize", {
					onclick: () => currentWindow.toggleMaximize(),
				})}

				{@render control("close", {
					onclick: () => currentWindow.close(),
				})}
			</div>
		{/if}
	</div>
</div>

<SettingsDialog />

{#snippet control(type: ControlType, rest: HTMLButtonAttributes)}
	<button
		class={[
			"flex h-title-bar w-9 items-center justify-center bg-transparent text-[10px] font-light transition-colors",
			"hover:bg-surface-3 hover:data-[control=close]:bg-[#ff0000] hover:data-[control=close]:text-white",
		]}
		data-control={type}
		{...rest}
	>
		{#if type === "minimize"}
			{"\uE921"}
		{:else if type === "maximize"}
			{maximized ? "\uE923" : "\uE922"}
		{:else}
			{"\uE8BB"}
		{/if}
	</button>
{/snippet}

<style>
	[data-control] {
		text-rendering: optimizeLegibility;
		font-family: "Segoe Fluent Icons", "Segoe MDL2 Assets";
	}
</style>
