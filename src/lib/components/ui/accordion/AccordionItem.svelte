<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { AccordionItem } from "@ui-sdk/svelte/accordion";

	import { cn } from "#lib/util/styles.ts";

	const { class: className, ...rest }: ComponentProps<typeof AccordionItem> = $props();
</script>

<AccordionItem class={cn("flex flex-col border-b border-line", className)} {...rest} />
