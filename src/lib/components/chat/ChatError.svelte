<script lang="ts">
	import { IconWarning } from "#lib/icons.ts";

	interface Props {
		message: string;
	}

	const { message }: Props = $props();
</script>

<div
	class="chat-error rounded-t-panel border border-b-0 border-line bg-tint px-3 py-2 text-detail transition-colors duration-200 has-[+div_input:focus-visible]:border-line-strong"
>
	<div class="flex gap-1.5">
		<IconWarning class="first-line-icon text-warning [--icon-size:--spacing(3)]" />

		<p class="text-fg-muted">{message}</p>
	</div>
</div>
