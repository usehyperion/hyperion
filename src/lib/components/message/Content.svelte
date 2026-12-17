<script lang="ts">
	import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
	import Emote from "#lib/components/emote/Emote.svelte";
	import User from "#lib/components/user/User.svelte";

	interface Props {
		message: UserMessage;
		nested?: boolean;
	}

	const { message, nested = false }: Props = $props();
</script>

<p
	class={["message-content inline", message.action && "italic"]}
	data-slot="message-content"
	style:color={message.action ? message.author.color : null}
>
	{#each message.nodes as node, i}
		{#if node.type === "link"}
			{#if node.marked}
				<mark class="wrap-anywhere">{node.value}</mark>
			{:else}
				<a href={node.data.url.toString()} target="_blank">{node.value}</a>
			{/if}
		{:else if node.type === "mention"}
			<!-- Twitch prefixes reply text with a mention of the parent's author,
			which the reply header already shows. -->
			{#if !message.reply || i > 0}
				{#if node.marked}
					<mark class="font-semibold wrap-break-word">
						@{node.data.user?.displayName ?? node.value.slice(1)}
					</mark>
				{:else if !node.data.user}
					<span class="mention font-semibold wrap-break-word">
						{node.value}
					</span>
				{:else}
					<User {message} mention={node.data.user} {nested} />
				{/if}
			{/if}
		{:else if node.type === "cheer"}
			{#if node.marked}
				<mark class="wrap-anywhere">{node.data.prefix + node.data.bits}</mark>
			{:else}
				{const srcset = $derived(
					node.data.tier.images.flatMap((img) =>
						img ? [`${img.url} ${img.dpiScale}x`] : [],
					),
				)}

				<img
					class="cheer -my-2 inline-block align-middle"
					srcset={srcset.join(", ")}
					alt="{node.data.prefix} {node.data.bits}"
					width="28"
					height="28"
				/>

				<span class="cheer-amount font-semibold" style:color={node.data.tier.color}
					>{node.data.bits}</span
				>
			{/if}
		{:else if node.type === "emote"}
			{#if node.marked}
				<mark class="wrap-anywhere">{node.data.emote.displayName}</mark>
			{:else}
				<Emote emote={node.data.emote} layers={node.data.layers} />
			{/if}
		{:else}
			<svelte:element this={node.marked ? "mark" : "span"} class="wrap-anywhere">
				{node.value}
			</svelte:element>
		{/if}
	{/each}
</p>

<style>
	mark {
		color: var(--color-fg);
		background-color: --alpha(var(--color-danger) / 40%);
	}
</style>
