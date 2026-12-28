<script lang="ts">
	import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
	import { app } from "#lib/app.svelte.ts";
	import { highlightOf, matchesKeyword } from "#lib/chat/highlights.ts";
	import { IconRepliedTo } from "#lib/icons.ts";
	import { createMessageMenu } from "#lib/menus/message-menu.ts";
	import { openMenu } from "#lib/menus/util.ts";
	import { deletedAppearance, settings } from "#lib/settings.ts";

	import Callout from "./Callout.svelte";
	import Highlight from "./Highlight.svelte";
	import Message from "./Message.svelte";
	import QuickActions from "./QuickActions.svelte";
	import Redemption from "./Redemption.svelte";

	interface Props {
		message: UserMessage;
	}

	const { message }: Props = $props();

	const customMatched = $derived(
		settings.state["highlights.keywords"].find(
			(config) => config.enabled && matchesKeyword(message.text, config),
		),
	);

	const hlType = $derived(
		highlightOf(
			message.text,
			message.viewer,
			app.user?.username,
			settings.state["highlights.viewers"],
		),
	);

	const jumpedTo = $derived(message.channel.chat.jumpTarget?.id === message.id);

	function getSuspicionInfo() {
		if (!message.viewer.suspicious) {
			return;
		}

		if (message.viewer.monitored) {
			return "Monitoring";
		}

		if (message.viewer.restricted) {
			return "Restricted";
		}

		if (message.viewer.possibleBanEvader) {
			return "Possible Ban Evader";
		}
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class={["message group relative", jumpedTo ? "bg-accent/20" : "transition-colors duration-500"]}
	aria-disabled={message.deleted}
	data-deleted={deletedAppearance(message)}
	data-action={message.action || undefined}
	data-author={message.author.username}
	style:--user-color={message.author.color}
	oncontextmenu={(event) => openMenu(event, () => createMessageMenu(message))}
>
	{#if !message.deleted && !message.channel.banned}
		<QuickActions class="absolute top-0 right-2 z-10 -translate-y-1/2" {message} />
	{/if}

	{#if message.redemption}
		<Redemption reward={message.redemption} {message} />
	{:else if message.highlighted}
		<Callout class="highlighted" color={message.source.user.color}>
			<Message {message} />
		</Callout>
	{:else if settings.state["highlights.enabled"]}
		{#if hlType}
			{const config = $derived(settings.state["highlights.viewers"][hlType])}

			<Highlight type={hlType} info={getSuspicionInfo()} {config}>
				{@render content(config.style !== "background")}
			</Highlight>
		{:else if customMatched && message.author.id !== app.user?.id}
			<Highlight type="custom" config={customMatched}>
				{@render content(customMatched.style !== "background")}
			</Highlight>
		{:else}
			{@render content(false)}
		{/if}
	{:else}
		{@render content(false)}
	{/if}
</div>

{#snippet content(bordered: boolean)}
	<!-- A highlight's margin and border already take up 5px of the 12px gutter. -->
	<div
		class={[
			"message-body py-(--message-spacing) not-group-aria-disabled:hover:bg-tint",
			bordered ? "px-1.75" : "px-3",
		]}
	>
		{#if message.reply}
			{const viewer = $derived(message.channel.viewers.get(message.reply.parent.user.id))}

			{const parentId = $derived(message.reply.parent.message_id)}
			{const inChat = $derived(message.channel.chat.has(parentId))}

			<button
				class="reply group/reply mb-0.5 flex w-full items-center gap-2 text-left enabled:cursor-pointer"
				type="button"
				title={inChat ? "Jump to message" : undefined}
				disabled={!inChat}
				onclick={() => message.channel.chat.jumpTo(parentId)}
			>
				<IconRepliedTo class="ml-0.5 shrink-0 scale-x-125 text-fg-muted" />

				<div class="line-clamp-1 text-detail">
					<span style={viewer?.user.mentionStyle}>
						@{message.reply.parent.user.name}
					</span>:

					<p
						class="reply-text inline text-fg-muted transition-colors group-enabled/reply:group-hover/reply:text-fg"
					>
						{message.reply.parent.message_text}
					</p>
				</div>
			</button>
		{/if}

		<Message {message} />
	</div>
{/snippet}
