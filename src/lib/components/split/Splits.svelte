<script lang="ts">
	import type { Component, Snippet } from "svelte";
	import type { WorkspaceChangeDetails, WorkspaceClasses, WorkspaceIcon } from "svelte-splite";
	import type { SvelteHTMLElements } from "svelte/elements";
	import { ToolbarButton, Workspace } from "svelte-splite";

	import type { Layout } from "#lib/splits/types.ts";
	import { app } from "#lib/app.svelte.ts";
	import { buttonVariants } from "#lib/components/ui/Button.svelte";
	import {
		IconClose,
		IconDock,
		IconGrip,
		IconMaximize,
		IconMore,
		IconRestore,
		IconSplitDown,
		IconSplitRight,
		IconUnfoldLess,
		IconUnfoldMore,
	} from "#lib/icons.ts";
	import { CHANNEL_MIME, createTab } from "#lib/splits/layout.ts";

	import SplitView from "./SplitView.svelte";
	import Tab from "./Tab.svelte";

	interface Props {
		/**
		 * Rendered when no group is docked.
		 */
		empty: Snippet;
	}

	const { empty }: Props = $props();

	const icons: Record<WorkspaceIcon, Component<SvelteHTMLElements["svg"]>> = {
		close: IconClose,
		collapse: IconUnfoldLess,
		expand: IconUnfoldMore,
		maximize: IconMaximize,
		restore: IconRestore,
		more: IconMore,
		dock: IconDock,
		grip: IconGrip,
	};

	const action = buttonVariants({ variant: "ghost", size: "icon-sm" });

	const classes: WorkspaceClasses = {
		header: "border-b bg-surface-1",
		tabList: "scrollbar-none items-stretch overflow-x-auto",
		tab: [
			"group h-full flex max-w-48 shrink-0 items-center gap-x-1.5 border-r px-2 text-body text-fg-muted select-none",
			"hover:bg-surface-0/50 hover:text-fg aria-selected:bg-surface-0 aria-selected:text-fg",
		],
		tabTitle: "flex min-w-0 items-center gap-x-1.5",
		tabClose: [
			"ml-auto flex size-5 shrink-0 items-center justify-center rounded-sm hover:bg-surface-2",
			"opacity-0 group-hover:opacity-100 group-aria-selected:opacity-100 [&_svg]:size-3",
		],
		toolbar: "items-center gap-0.5 px-1",
		action,
		menu: "popup-surface min-w-40 p-1 outline-none",
		menuItem:
			"flex h-control-sm cursor-default items-center rounded-sm px-2 text-body outline-none select-none data-disabled:opacity-50 data-highlighted:bg-surface-3",
		splitHandle: [
			"bg-surface-2 transition-colors data-dragging:bg-accent data-hovering:bg-accent",
			"data-[orientation=horizontal]:w-1 data-[orientation=vertical]:h-1",
		],
		window: "overflow-hidden rounded-panel border border-line bg-surface-1 shadow-raised",
		windowGrip: action,
		indicator:
			"bg-fg/50 brightness-50 transition-[top,left,width,height] duration-75 ease-out data-line:bg-fg",
	};

	/**
	 * The channel dropped from the sidebar, whose group is focused once the drop is committed.
	 */
	let dropped: string | undefined;

	function onExternalDrop(data: DataTransfer) {
		const channel = app.channels.get(data.getData(CHANNEL_MIME));

		if (!channel) {
			return null;
		}

		dropped = channel.id;
		return createTab(channel);
	}

	function onLayoutChange(next: Layout, details: WorkspaceChangeDetails) {
		if (details.reason !== "close") {
			return;
		}

		const closed = Object.keys(app.splits.layout.tabs).filter((id) => !(id in next.tabs));
		void app.leaveClosed(closed);
	}

	function onLayoutCommit() {
		app.splits.commit(dropped);
		dropped = undefined;
	}

	function trackFocus(event: Event) {
		if (!(event.target instanceof Element)) {
			return;
		}

		const id = event.target.closest<HTMLElement>("[data-dock-stack]")?.dataset.dockStack;

		if (id) {
			app.splits.focusedStackId = id;
		}
	}
</script>

<Workspace
	class="size-full"
	bind:layout={app.splits.layout}
	{classes}
	{empty}
	headerSize={32}
	popouts={false}
	acceptExternal={(data) => data.types.includes(CHANNEL_MIME)}
	{onExternalDrop}
	{onLayoutChange}
	{onLayoutCommit}
	onfocusin={trackFocus}
	onpointerdowncapture={trackFocus}
>
	{#snippet content(tab)}
		<SplitView {tab} />
	{/snippet}

	{#snippet tab(data)}
		<Tab tab={data} />
	{/snippet}

	{#snippet icon(name)}
		{@const Icon = icons[name]}
		<Icon aria-hidden="true" />
	{/snippet}

	{#snippet toolbar(group, defaults)}
		<ToolbarButton
			class={action}
			title="Split right"
			aria-label="Split right"
			onclick={() => app.splits.split(group.stack.id, "right")}
		>
			<IconSplitRight aria-hidden="true" />
		</ToolbarButton>

		<ToolbarButton
			class={action}
			title="Split down"
			aria-label="Split down"
			onclick={() => app.splits.split(group.stack.id, "down")}
		>
			<IconSplitDown aria-hidden="true" />
		</ToolbarButton>

		{@render defaults()}

		<ToolbarButton
			class={action}
			title="Close split"
			aria-label="Close split"
			onclick={() => app.closePane(group.stack.id)}
		>
			<IconClose aria-hidden="true" />
		</ToolbarButton>
	{/snippet}
</Workspace>
