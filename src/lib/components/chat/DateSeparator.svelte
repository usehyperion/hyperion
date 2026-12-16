<script lang="ts">
	import { cn } from "#lib/util/styles.ts";

	import ChatSeparator from "./ChatSeparator.svelte";

	interface Props {
		class?: string;
		date: Date;
	}

	const { date, class: className }: Props = $props();
</script>

<ChatSeparator class={cn("date-separator", className)}>
	<time datetime={date.toISOString()}>
		{date.toLocaleDateString(navigator.languages, { dateStyle: "long" })}
	</time>
</ChatSeparator>
