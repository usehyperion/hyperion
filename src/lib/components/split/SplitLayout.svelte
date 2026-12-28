<script lang="ts" generics="T">
	import type { Snippet } from "svelte";

	import type { SplitController } from "#lib/splits/controller.svelte.ts";
	import type { Rect, SplitFrame } from "#lib/splits/geometry.ts";
	import type { Pane, SplitDirection, Tab } from "#lib/splits/types.ts";
	import { IconClose } from "#lib/icons.ts";

	interface Props {
		controller: SplitController<T>;
		oncontextmenu?: (event: MouseEvent, tab: Tab<T>) => void;
		tab: Snippet<[tab: Tab<T>]>;
		content: Snippet<[tab: Tab<T>]>;
		actions?: Snippet<[pane: Pane<T>]>;
		empty?: Snippet<[pane: Pane<T>]>;
	}

	const { controller, tab: tabLabel, content, actions, empty, oncontextmenu }: Props = $props();

	const uid = $props.id();

	const RESIZE_STEP = 0.05;

	const RESIZE_KEYS: Record<string, number> = {
		ArrowLeft: -RESIZE_STEP,
		ArrowUp: -RESIZE_STEP,
		ArrowRight: RESIZE_STEP,
		ArrowDown: RESIZE_STEP,
	};

	const OVERLAYS: Record<SplitDirection, string> = {
		left: "top-0 left-0 w-1/2 h-full",
		right: "top-0 left-1/2 w-1/2 h-full",
		up: "top-0 left-0 w-full h-1/2",
		down: "top-1/2 left-0 w-full h-1/2",
	};

	const target = $derived(controller.drag?.target ?? null);
	const dropIndex = $derived(target && "index" in target ? target.index : undefined);
	const marked = $derived(controller.panes.length > 1 ? controller.focused : null);

	const dropRect = $derived(
		dropIndex === undefined
			? controller.geometry.panes.find(({ pane }) => pane.id === target?.paneId)?.rect
			: undefined,
	);

	// Svelte reorders keyed blocks by moving their elements, which resets their scroll position and
	// focus. Sorting by id keeps an open tab's element in place wherever the tab goes.
	const visible = $derived(
		controller.geometry.panes
			.flatMap(({ pane, rect }) => {
				const tab = pane.tabs.find((tab) => tab.id === pane.active);
				return tab ? [{ tab, pane, rect }] : [];
			})
			.toSorted((a, b) => (a.tab.id < b.tab.id ? -1 : 1)),
	);

	/**
	 * Places an element over the rect, leaving room for the resize handles between panes.
	 */
	function inset({ left, top, width, height }: Rect) {
		return [top, 1 - left - width, 1 - top - height, left]
			.map((edge) => (edge > 0.0001 ? `calc(${edge * 100}% + 2px)` : "0"))
			.join(" ");
	}

	function handleStyle({ split, rect }: SplitFrame<T>) {
		return split.axis === "horizontal"
			? `left: calc(${(rect.left + rect.width * split.ratio) * 100}% - 2px); top: ${rect.top * 100}%; width: 4px; height: ${rect.height * 100}%`
			: `top: calc(${(rect.top + rect.height * split.ratio) * 100}% - 2px); left: ${rect.left * 100}%; height: 4px; width: ${rect.width * 100}%`;
	}

	function resizeWithKeys(event: KeyboardEvent, { split }: SplitFrame<T>) {
		const step = RESIZE_KEYS[event.key];

		if (step && !event.altKey) {
			event.preventDefault();
			controller.resize(split.id, split.ratio + step);
		}
	}

	function handleTabKeys(event: KeyboardEvent, pane: Pane<T>) {
		const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		const close = event.key === "Delete" || event.key === "Backspace";

		if (event.altKey || !pane.active || !(offset || close)) {
			return;
		}

		event.preventDefault();
		controller.focus(pane.id);

		if (offset) {
			controller.cycle(offset);
		} else {
			controller.closeTab(pane.active);
		}

		document.getElementById(`${uid}-tab-${controller.focused?.active}`)?.focus();
	}

	function scrollTabs(event: WheelEvent & { currentTarget: HTMLElement }) {
		if (!event.deltaX) {
			event.currentTarget.scrollLeft += event.deltaY;
		}
	}

	function scrollIntoView(element: HTMLElement) {
		element.scrollIntoView({ block: "nearest", inline: "nearest" });
	}
</script>

<div class="split-layout relative size-full" {@attach controller.attach}>
	{#each controller.geometry.panes as { pane, rect } (pane.id)}
		<div
			class="split absolute flex flex-col"
			data-focused={pane === controller.focused || undefined}
			onfocusin={() => controller.focus(pane.id)}
			onpointerdowncapture={() => controller.focus(pane.id)}
			style:inset={inset(rect)}
		>
			<div class="tab-bar relative flex h-bar shrink-0 items-center border-b bg-surface-1">
				{#if pane === marked && !pane.active}
					{@render focusMark()}
				{/if}

				<div
					class="flex h-full min-w-0 grow scrollbar-none items-stretch overflow-x-auto"
					role="tablist"
					tabindex="-1"
					data-split-tabs={pane.id}
					onkeydown={(event) => handleTabKeys(event, pane)}
					onwheel={scrollTabs}
				>
					{#each pane.tabs as tab, index (tab.id)}
						{@render tabButton(tab, pane, index)}
					{/each}

					{#if target?.paneId === pane.id && dropIndex === pane.tabs.length}
						<div class="w-0.5 shrink-0 self-stretch bg-fg" aria-hidden="true"></div>
					{/if}
				</div>

				{#if actions}
					<div
						class="tab-bar-actions flex h-full shrink-0 items-center gap-x-1 border-l px-1 text-fg-muted"
					>
						{@render actions(pane)}
					</div>
				{/if}
			</div>

			{#if !pane.active}
				<div
					class="split-empty min-h-0 grow outline-none"
					tabindex="-1"
					data-split-content={pane.id}
				>
					{@render empty?.(pane)}
				</div>
			{/if}
		</div>
	{/each}

	{#each visible as { tab, pane, rect } (tab.id)}
		<div
			id="{uid}-content-{tab.id}"
			class="split-content absolute mt-bar outline-none"
			role="tabpanel"
			tabindex="-1"
			aria-labelledby="{uid}-tab-{tab.id}"
			data-split-content={pane.id}
			onfocusin={() => controller.focus(pane.id)}
			onpointerdowncapture={() => controller.focus(pane.id)}
			style:inset={inset(rect)}
		>
			{@render content(tab)}
		</div>
	{/each}

	{#each controller.geometry.splits as frame (frame.split.id)}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class={[
				"split-resizer absolute z-10 touch-none bg-surface-2 transition-colors outline-none hover:bg-accent focus-visible:bg-accent active:bg-accent",
				"before:absolute before:-inset-1",
				frame.split.axis === "horizontal" ? "cursor-col-resize" : "cursor-row-resize",
			]}
			role="separator"
			tabindex="0"
			aria-label="Resize split"
			aria-orientation={frame.split.axis === "horizontal" ? "vertical" : "horizontal"}
			aria-valuenow={Math.round(frame.split.ratio * 100)}
			onpointerdown={(event) => controller.startResize(event, frame)}
			onkeydown={(event) => resizeWithKeys(event, frame)}
			style={handleStyle(frame)}
		></div>
	{/each}

	{#if target && dropRect}
		<div
			class="pointer-events-none absolute z-20 mt-bar"
			aria-hidden="true"
			data-split-drop
			style:inset={inset(dropRect)}
		>
			<div
				class={[
					"absolute bg-fg/50 brightness-50 transition-[top,left,width,height] duration-75 ease-out",
					"direction" in target ? OVERLAYS[target.direction] : "top-0 left-0 size-full",
				]}
			></div>
		</div>
	{/if}
</div>

{#if controller.drag}
	<div
		class="pointer-events-none fixed top-0 left-0 z-50 flex items-center gap-1.5 rounded-control border border-line-strong bg-surface-1 px-2 py-1 text-body shadow-popup"
		aria-hidden="true"
		data-split-preview
		style:translate="{controller.drag.x + 12}px {controller.drag.y + 12}px"
	>
		{@render tabLabel(controller.drag.tab)}
	</div>
{/if}

{#snippet focusMark()}
	<div class="split-focus absolute inset-x-0 top-0 h-0.5 bg-fg" aria-hidden="true"></div>
{/snippet}

{#snippet tabButton(tab: Tab<T>, pane: Pane<T>, index: number)}
	{const active = $derived(pane.active === tab.id)}

	<!-- Keys are handled by the tab list. -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		id="{uid}-tab-{tab.id}"
		class={[
			"tab group relative flex h-full max-w-48 min-w-32 items-center gap-1.5 border-r ps-3 pe-1.5 text-body -outline-offset-2 select-none",
			active
				? "shrink-0 bg-surface-2 text-fg"
				: "text-fg-muted hover:bg-surface-2/50 hover:text-fg",
			controller.drag?.tab.id === tab.id && "opacity-50",
			target?.paneId === pane.id &&
				dropIndex === index &&
				"shadow-[inset_2px_0_0_var(--color-fg)]",
		]}
		role="tab"
		tabindex={active ? 0 : -1}
		aria-controls={active ? `${uid}-content-${tab.id}` : undefined}
		aria-selected={active}
		data-tab={tab.id}
		onclick={() => controller.activate(tab.id)}
		onauxclick={(event) => event.button === 1 && controller.closeTab(tab.id)}
		onpointerdown={(event) => controller.startDrag(event, tab)}
		oncontextmenu={(event) => oncontextmenu?.(event, tab)}
		{@attach active && scrollIntoView}
	>
		{#if active && pane === marked}
			{@render focusMark()}
		{/if}

		{@render tabLabel(tab)}

		<button
			class={[
				"tab-close ml-auto flex size-5 shrink-0 items-center justify-center rounded-sm hover:bg-surface-3",
				!active && "opacity-0 group-hover:opacity-100",
			]}
			tabindex="-1"
			aria-label="Close tab"
			onclick={(event) => {
				event.stopPropagation();
				controller.closeTab(tab.id);
			}}
		>
			<IconClose class="size-3" />
		</button>
	</div>
{/snippet}
