<script lang="ts">
	import type { TextControlProps } from "@ui-sdk/svelte/input";
	import type { HTMLInputAttributes } from "svelte/elements";
	import { Input } from "@ui-sdk/svelte/input";

	import { cn } from "#lib/util/styles.ts";

	// Svelte types `value` and `defaultValue` as `any`, which would swallow the
	// `string` types from `TextControlProps` in the intersection.
	type BaseProps = Omit<HTMLInputAttributes, "value" | "defaultValue"> & TextControlProps;

	interface Props extends BaseProps {
		bare?: boolean;
		ref?: HTMLInputElement | null;
	}

	let {
		class: className,
		bare = false,
		type = "text",
		value = $bindable(),
		ref = $bindable(null),
		...rest
	}: Props = $props();
</script>

<Input
	class={cn(
		bare
			? "min-w-0 bg-transparent text-body outline-none placeholder:text-fg-faint"
			: "control-field w-full",
		"selection:bg-fg/20",
		className,
	)}
	{type}
	{...rest}
	bind:value
>
	{#snippet render({ props })}
		<input {...props} bind:this={ref} />
	{/snippet}
</Input>
