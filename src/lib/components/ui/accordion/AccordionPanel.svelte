<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { AccordionPanel } from "@ui-sdk/svelte/accordion";

	import { cn } from "#lib/util/styles.ts";

	const { class: className, ...rest }: ComponentProps<typeof AccordionPanel> = $props();
</script>

<AccordionPanel class={cn("px-3 py-2.5 text-body", className)} {...rest} />
