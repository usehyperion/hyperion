<script lang="ts">
	import type { HTMLAttributes } from "svelte/elements";
	import {
		Slider,
		SliderControl,
		SliderIndicator,
		SliderThumb,
		SliderTrack,
		SliderValue,
	} from "@ui-sdk/svelte/slider";

	import type { ClassValue } from "#lib/util/styles.ts";
	import { clamp } from "#lib/util/math.ts";
	import { cn } from "#lib/util/styles.ts";

	import { tooltipSurfaceClass } from "./Tooltip.svelte";

	const THUMB_INSET = 10;

	interface Preview {
		start: number;
		size: number;
		center: number;
		position: number;
		before: boolean;
	}

	interface Props extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
		value?: number;
		min?: number;
		max?: number;
		disabled?: boolean;
		readOnly?: boolean;
		name?: string;
		step?: number | number[];
		showSteps?: boolean;
		showValue?: boolean;
		formatValue?: (value: number) => string;
		label?: string;
		trackClass?: ClassValue;
		fillClass?: ClassValue;
		thumbClass?: ClassValue;
	}

	let {
		class: className,
		value = $bindable(),
		min = 0,
		max = 100,
		step = 1,
		disabled = false,
		showSteps = false,
		showValue = true,
		formatValue,
		label,
		trackClass,
		fillClass,
		thumbClass,
		...rest
	}: Props = $props();

	let rail: HTMLElement | null = null;
	let preview = $state<Preview>();

	const stops = $derived(
		Array.isArray(step) ? [...new Set(step)].toSorted((a, b) => a - b) : null,
	);

	const bounds = $derived(
		stops ? { min: 0, max: stops.length - 1, step: 1 } : { min, max, step: step as number },
	);

	const position = $derived.by(() => {
		if (value === undefined) {
			return bounds.min;
		}

		return stops ? nearestStop(value, stops) : value;
	});

	const tickCount = $derived(
		stops || showSteps ? Math.floor((bounds.max - bounds.min) / bounds.step) + 1 : 0,
	);

	const readout = $derived(label ? `${label}: ${display(position)}` : display(position));
	const widestReadout = $derived(
		label ? `${label}: ${display(bounds.max)}` : display(bounds.max),
	);

	function nearestStop(target: number, list: number[]) {
		let best = 0;

		for (let i = 1; i < list.length; i++) {
			if (Math.abs(list[i] - target) < Math.abs(list[best] - target)) {
				best = i;
			}
		}

		return best;
	}

	function display(at: number) {
		const actual = stops ? stops[at] : at;
		return formatValue?.(actual) ?? String(actual);
	}

	function write(next: number | number[]) {
		const at = Array.isArray(next) ? next[0] : next;
		value = stops ? stops[at] : at;
	}

	function ratio(at: number) {
		return bounds.max === bounds.min ? 0 : (at - bounds.min) / (bounds.max - bounds.min);
	}

	function snap(raw: number) {
		const snapped = Math.round((raw - bounds.min) / bounds.step) * bounds.step + bounds.min;
		return clamp(bounds.min, snapped, bounds.max);
	}

	// Measures in layout pixels so a transformed ancestor (like an opening
	// dialog) doesn't skew the preview.
	function previewAt(event: PointerEvent) {
		if (disabled || !rail || rail.hasAttribute("data-dragging")) {
			return;
		}

		const rect = rail.getBoundingClientRect();
		const width = rail.offsetWidth;

		if (width <= 0 || rect.width <= 0) {
			return;
		}

		const local = clamp(0, (event.clientX - rect.left) / (rect.width / width), width);
		const target = snap(bounds.min + (local / width) * (bounds.max - bounds.min));
		const center = ratio(target) * width;
		const thumb = ratio(position) * width;

		// Run into the rounded cap at either end so the bar leaves no gap.
		let edge = center;

		if (target === bounds.min) {
			edge = -(THUMB_INSET - 1);
		} else if (target === bounds.max) {
			edge = width + THUMB_INSET - 1;
		}

		preview = {
			start: Math.min(thumb, edge),
			size: Math.abs(edge - thumb),
			center,
			position: target,
			before: edge < thumb,
		};
	}
</script>

<Slider
	class={cn(
		"group/slider flex w-full touch-none items-center gap-2 select-none data-disabled:opacity-50",
		className,
	)}
	min={bounds.min}
	max={bounds.max}
	step={bounds.step}
	format={display}
	{disabled}
	{...rest}
	bind:value={() => position, write}
>
	<SliderControl
		class="slider-control group/control relative flex h-9 min-w-0 flex-1 cursor-ew-resize items-center data-disabled:cursor-not-allowed"
		onpointerdown={() => (preview = undefined)}
		onpointerleave={() => (preview = undefined)}
		onpointermove={previewAt}
	>
		<span
			class={cn(
				"slider-rail pointer-events-none absolute inset-x-0 h-4.5 rounded-full border border-line-strong",
				trackClass,
			)}
			aria-hidden="true"
		></span>

		<SliderTrack class="relative mx-2.5 h-4 flex-1">
			{#snippet render({ props, children, state })}
				<div {...props} bind:this={rail}>
					{@render children?.(state)}
				</div>
			{/snippet}

			<SliderIndicator
				class={cn(
					"-ms-2.25 box-content h-full rounded-s-full bg-fg/10 ps-2.25 transition-[left,width] duration-300 ease-out-quint data-dragging:transition-none",
					fillClass,
				)}
			/>

			<span
				class={cn(
					"slider-preview pointer-events-none absolute h-full bg-fg/20 transition-opacity duration-150",
					preview ? "opacity-100" : "opacity-0",
					preview?.before ? "rounded-s-full" : "rounded-e-full",
				)}
				style:left="{preview?.start ?? 0}px"
				style:width="{preview?.size ?? 0}px"
				aria-hidden="true"
			></span>

			{#if tickCount > 2 && tickCount <= 100}
				{#each { length: tickCount - 2 }, index (index)}
					<span
						class={[
							"slider-tick pointer-events-none absolute top-1/2 size-1 -translate-1/2 rounded-full bg-fg-muted/40",
							"transition-[scale] duration-200 group-hover/control:scale-125",
						]}
						style:left="{((index + 1) / (tickCount - 1)) * 100}%"
						aria-hidden="true"
					></span>
				{/each}
			{/if}

			<SliderThumb
				class={[
					"top-1/2 z-2 flex size-5 -translate-1/2 items-center justify-center rounded-full",
					"transition-[left] duration-300 ease-out-quint data-dragging:transition-none",
					"outline-0 outline-offset-2 outline-focus outline-solid has-focus-visible:outline-[1.5px]",
				]}
				aria-label={label}
			>
				{#snippet render({ props, children, state })}
					<div {...props}>
						{@render children?.(state)}

						<span
							class={cn(
								"slider-knob size-4 rounded-full bg-surface-1 shadow-sm dark:bg-fg",
								thumbClass,
							)}
						></span>
					</div>
				{/snippet}
			</SliderThumb>

			{#if preview}
				<span
					class="pointer-events-none absolute bottom-full z-10 -translate-x-1/2"
					style:left="{preview.center}px"
					aria-hidden="true"
				>
					{@render tooltip(display(preview.position))}
				</span>
			{/if}
		</SliderTrack>
	</SliderControl>

	{#if showValue}
		<SliderValue
			class="inline-grid shrink-0 text-detail leading-none text-fg-muted tabular-nums group-has-[.slider-control:hover]/slider:font-medium data-dragging:font-medium"
		>
			<span
				class="invisible col-start-1 row-start-1 font-medium whitespace-nowrap"
				aria-hidden="true"
			>
				{widestReadout}
			</span>
			<span class="col-start-1 row-start-1 whitespace-nowrap">{readout}</span>
		</SliderValue>
	{/if}
</Slider>

{#snippet tooltip(text: string)}
	<span
		class={cn(
			tooltipSurfaceClass,
			"mb-1.5 block origin-bottom whitespace-nowrap tabular-nums",
			"transition-[opacity,scale] delay-100 duration-100 ease-out @starting:scale-95 @starting:opacity-0",
		)}
	>
		{text}
	</span>
{/snippet}
