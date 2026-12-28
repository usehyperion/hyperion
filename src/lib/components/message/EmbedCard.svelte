<script lang="ts">
	import type { EmbedCardProps } from "@usehyperion/plugin";

	const { href, label, type, media, children }: EmbedCardProps = $props();
</script>

<div
	class={[
		"embed group relative flex h-20 w-full max-w-100 gap-3 overflow-hidden rounded-panel border bg-surface-1",
		"transition-[background-color,border-color] hover:border-line-strong hover:bg-tint",
	]}
	data-type={type}
>
	<a class="absolute inset-0 z-10 rounded-panel" {href} target="_blank" aria-label={label}></a>

	<div class="relative shrink-0">
		{@render media()}
	</div>

	<div class="flex min-w-0 flex-col justify-center gap-0.5 py-2 pr-3">
		{@render children()}
	</div>
</div>
