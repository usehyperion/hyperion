<script lang="ts">
	import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
	import Message from "#lib/components/message/Message.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import { IconCancelReply } from "#lib/icons.ts";

	interface Props {
		target: UserMessage;
		oncancel: () => void;
	}

	const { target, oncancel }: Props = $props();
</script>

<div
	class="chat-reply rounded-t-panel border border-b-0 border-line bg-tint px-3 py-2 text-body transition-colors duration-200 has-[+div_input:focus-visible]:border-line-strong"
>
	<div class="flex items-center justify-between">
		<span class="text-fg-muted">Replying to:</span>

		<Button
			class="-me-1"
			size="icon-sm"
			variant="ghost"
			aria-label="Cancel reply"
			onclick={oncancel}
		>
			<IconCancelReply />
		</Button>
	</div>

	<div class="mt-1">
		<Message message={target} />
	</div>
</div>
