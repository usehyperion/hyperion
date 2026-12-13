<script lang="ts">
	import type { ComponentProps } from "svelte";
	import { TabsPanel } from "@ui-sdk/svelte/tabs";

	import { cn } from "#lib/util/styles.ts";

	const { class: className, ...rest }: ComponentProps<typeof TabsPanel> = $props();
</script>

<TabsPanel class={cn("min-w-0 rounded-control control-focus", className)} {...rest} />
