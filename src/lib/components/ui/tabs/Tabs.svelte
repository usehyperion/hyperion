<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { Tabs } from "@ui-sdk/svelte/tabs";

	import { cn } from "#lib/util/styles.ts";

	let { class: className, value = $bindable(), ...rest }: ComponentProps<typeof Tabs> = $props();
</script>

<Tabs class={cn("flex gap-2 horizontal:flex-col", className)} bind:value {...rest} />
