<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { Accordion } from "@ui-sdk/svelte/accordion";

	import { cn } from "#lib/util/styles.ts";

	let {
		class: className,
		value = $bindable(),
		...rest
	}: ComponentProps<typeof Accordion> = $props();
</script>

<Accordion class={cn("flex flex-col", className)} bind:value {...rest} />
