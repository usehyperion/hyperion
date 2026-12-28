<script lang="ts">
	import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
	import type { User } from "#lib/models/user.svelte.ts";

	import { getUserCard, openUserCardPopout } from "./UserCard.svelte";

	interface Props {
		message: UserMessage;
		nested?: boolean;

		/**
		 * A user mentioned in the message to render instead of its author.
		 */
		mention?: User;
	}

	const { message, nested = false, mention }: Props = $props();

	const card = getUserCard();

	const user = $derived(mention ?? message.author);

	function onclick(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
		if (event.shiftKey) {
			openUserCardPopout(user, message.channel);
		} else {
			card.open(user, message.channel, event.currentTarget);
		}
	}
</script>

{#snippet name(className: string, style: string | null, text: string)}
	<button
		class="{className} rounded-xs font-semibold wrap-break-word disabled:cursor-default"
		{style}
		type="button"
		disabled={nested}
		aria-haspopup="dialog"
		{onclick}
	>
		{text}
	</button>
{/snippet}

{#if mention}
	{@render name("mention", mention.mentionStyle, `@${mention.displayName}`)}
{:else}
	{@render name(
		"username",
		message.author.style,
		message.author.displayName,
	)}{#if !message.action}:{/if}
{/if}
