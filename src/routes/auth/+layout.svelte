<script lang="ts">
	const { children } = $props();
</script>

<main
	class="relative flex size-full h-full items-center justify-center overflow-hidden border-x bg-surface-0"
>
	<div class="flex flex-col items-center gap-y-8 px-6 text-center">
		{@render children()}
	</div>
</main>
