<script lang="ts" generics="T">
	import type { Snippet } from "svelte";
	import {
		ScrollArea,
		ScrollAreaScrollbar,
		ScrollAreaThumb,
		ScrollAreaViewport,
	} from "@ui-sdk/svelte/scroll-area";
	import { tick, untrack } from "svelte";
	import { prefersReducedMotion } from "svelte/motion";
	import { fly } from "svelte/transition";
	import { Virtualizer } from "virtua/svelte";

	import { IconScrollToBottom } from "#lib/icons.ts";
	import { settings } from "#lib/settings.ts";

	interface Props {
		class?: string;
		data: T[];
		showJumpButton?: boolean;

		/**
		 * Whether older items should be loaded with {@linkcode onloadmore} when scrolled near the
		 * top.
		 */
		lazy?: boolean;
		getKey: (item: T, index: number) => string | number;
		onloadmore?: () => Promise<unknown>;

		/**
		 * Called when scrolling away from or back to the bottom, and with `false` when unmounted.
		 */
		onpause?: (paused: boolean) => void;
		getMarkerColor?: (item: T) => string | null;
		children: Snippet<[item: T, index: number]>;
	}

	interface MarkedItem {
		index: number;
		color: string;
	}

	interface Marker {
		color: string;
		top: number;
		height: number;
	}

	// Arbitrary; corresponds to how much of the bottom of the list needs to be
	// visible (smaller = more, larger = less).
	const TOLERANCE = 15;

	// Distance from the top of the list at which older items start loading.
	const LOAD_THRESHOLD = 200;

	const {
		class: className,
		data,
		showJumpButton = true,
		lazy = false,
		getKey,
		onloadmore,
		onpause,
		getMarkerColor,
		children,
	}: Props = $props();

	let list = $state<Virtualizer<T>>();
	let scrollingPaused = $state(false);
	let lastSeen = $state.raw<T>();
	let countSnapshot = $state(0);
	let shifting = $state(false);
	let markers = $state.raw<Marker[]>([]);

	let loading = false;

	const observer = new ResizeObserver(() => {
		if (!scrollingPaused) {
			scrollToEnd();
		}
	});

	const newCount = $derived.by(() => {
		if (!scrollingPaused) {
			return 0;
		}

		// Counted from the last item seen when older items can be loaded so
		// that they aren't counted as new. Otherwise, the length is compared
		// so that items moved to the end aren't miscounted.
		return onloadmore
			? data.length - 1 - data.lastIndexOf(lastSeen!)
			: data.length - countSnapshot;
	});

	const hasNew = $derived(newCount > 0);

	const marked = $derived.by(() => {
		const items: MarkedItem[] = [];

		if (!getMarkerColor || settings.state["chat.hideScrollbar"]) {
			return items;
		}

		for (const [index, item] of data.entries()) {
			const color = getMarkerColor(item);

			if (color) {
				items.push({ index, color });
			}
		}

		return items;
	});

	// Offsets of new items can only be read once the list's effects have taken them in, which
	// happens before this runs.
	$effect(() => {
		placeMarkers(marked);
	});

	$effect(() => {
		if (data.length && !scrollingPaused) {
			scrollToEnd();
		}
	});

	$effect(() => {
		const paused = scrollingPaused;

		// Only pausing should rerun this, not whatever the callback reads.
		untrack(() => onpause?.(paused));

		return () => onpause?.(false);
	});

	export function scrollToIndex(index: number) {
		if (!scrollingPaused) {
			lastSeen = data.at(-1);
			countSnapshot = data.length;
			scrollingPaused = true;
		}

		list?.scrollToIndex(index, { align: "center" });
	}

	function placeMarkers(items: MarkedItem[]) {
		const handle = list;
		const scrollSize = handle?.getScrollSize() ?? 0;

		// Everything is in view when nothing overflows, so there's nothing to point out.
		if (!handle || !items.length || scrollSize <= handle.getViewportSize()) {
			markers = [];
			return;
		}

		markers = items.map(({ index, color }) => ({
			color,
			top: handle.getItemOffset(index) / scrollSize,
			height: handle.getItemSize(index) / scrollSize,
		}));
	}

	function scrollToEnd() {
		list?.scrollToIndex(data.length - 1, { align: "end" });
	}

	function handleScroll(offset: number) {
		if (!list) {
			return;
		}

		const atBottom = offset >= list.getScrollSize() - list.getViewportSize() - TOLERANCE;

		if (!atBottom && !scrollingPaused) {
			lastSeen = data.at(-1);
			countSnapshot = data.length;
		}

		scrollingPaused = !atBottom;

		if (lazy && offset < LOAD_THRESHOLD) {
			void loadMore();
		}
	}

	async function loadMore() {
		if (loading || !onloadmore) {
			return;
		}

		loading = true;
		shifting = true;

		try {
			await onloadmore();

			// Keep the current items in place as older ones are prepended.
			await tick();
		} finally {
			shifting = false;
			loading = false;
		}
	}
</script>

<div
	class="reverse-scroll relative h-full"
	{@attach (element) => {
		observer.observe(element);

		return () => observer.disconnect();
	}}
>
	{#if showJumpButton && scrollingPaused}
		<div class="absolute inset-x-0 bottom-4 z-10 flex justify-center">
			<button
				class={[
					"jump-button flex items-center rounded-full border border-line-strong bg-surface-3/90 p-1.5 text-caption font-medium text-fg shadow-popup backdrop-blur-lg transition-[background-color,padding] duration-200 ease-out hover:bg-surface-3",
					hasNew && "pr-3",
				]}
				type="button"
				aria-label={hasNew
					? `Jump to latest, ${newCount} new ${newCount === 1 ? "message" : "messages"}`
					: "Jump to latest"}
				onclick={scrollToEnd}
				transition:fly={{ y: prefersReducedMotion.current ? 0 : 16, duration: 200 }}
			>
				<IconScrollToBottom class="size-4 shrink-0" aria-hidden="true" />

				<span
					class="grid overflow-hidden transition-[grid-template-columns] duration-200 ease-out"
					style:grid-template-columns={hasNew ? "minmax(0, 1fr)" : "minmax(0, 0fr)"}
				>
					<span class="overflow-hidden pl-1.5 whitespace-nowrap">
						{newCount} new {newCount === 1 ? "message" : "messages"}
					</span>
				</span>
			</button>
		</div>
	{/if}

	<ScrollArea class="size-full">
		<!-- WebKit before scrollbar-width support still draws native scrollbars. -->
		<ScrollAreaViewport
			class="{className} scroll-fade size-full contain-strict [&::-webkit-scrollbar]:hidden"
		>
			<Virtualizer
				{data}
				shift={shifting}
				{getKey}
				{children}
				onscroll={handleScroll}
				onresize={() => placeMarkers(marked)}
				bind:this={list}
			/>
		</ScrollAreaViewport>

		{#if !settings.state["chat.hideScrollbar"]}
			<div
				class="pointer-events-none absolute inset-y-0.5 right-0.5 w-1.5"
				aria-hidden="true"
			>
				{#each markers as marker}
					<div
						class="gutter-marker absolute inset-x-0 min-h-0.5"
						style:top="{marker.top * 100}%"
						style:height="{marker.height * 100}%"
						style:background-color={marker.color}
					></div>
				{/each}
			</div>

			<ScrollAreaScrollbar
				class="w-2.5 p-0.5 opacity-0 transition-opacity duration-150 data-visible:opacity-50"
				orientation="vertical"
			>
				<ScrollAreaThumb class="w-full rounded-full bg-fg-muted" />
			</ScrollAreaScrollbar>
		{/if}
	</ScrollArea>
</div>
