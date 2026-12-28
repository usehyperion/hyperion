<script lang="ts">
	import { TooltipTrigger } from "@ui-sdk/svelte/tooltip";

	import type { MessageAction } from "#lib/menus/message-actions.ts";
	import type { UserMessage } from "#lib/models/message/user-message.svelte.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import { getHintTooltip } from "#lib/components/ui/HintTooltip.svelte";
	import Separator from "#lib/components/ui/Separator.svelte";
	import { messageActions as actions, runAction } from "#lib/menus/message-actions.ts";
	import { settings } from "#lib/settings.ts";

	interface Props {
		class?: string;
		message: UserMessage;
	}

	const { class: className, message }: Props = $props();

	const tooltip = getHintTooltip();
</script>

<div
	class={[
		"quick-actions flex items-center gap-px rounded-control border border-line-strong bg-surface-1 p-0.5 shadow-popup",
		"pointer-events-none scale-95 opacity-0 transition-[opacity,scale] duration-150 ease-out-quart",
		"group-hover:pointer-events-auto group-hover:scale-100 group-hover:opacity-100",
		"focus-within:pointer-events-auto focus-within:scale-100 focus-within:opacity-100",
		className,
	]}
	role="group"
	aria-label="Message actions"
>
	{@render action(actions.copy)}
	{@render action(actions.reply)}

	{#if message.deletable && settings.state["moderation.quickActions.show"]}
		<div class="h-4">
			<Separator orientation="vertical" class="mx-1 self-center" />
		</div>

		{@render action(actions.delete)}
		{@render action(actions.timeout)}
		{@render action(actions.ban)}
	{/if}
</div>

{#snippet action(config: MessageAction)}
	<TooltipTrigger controller={tooltip} payload={config.label()}>
		{#snippet render({ props })}
			<Button
				class={[
					"text-fg-muted",
					config.moderation ? "hover:bg-danger/10 hover:text-danger" : "hover:text-fg",
				]}
				size="icon-sm"
				variant="ghost"
				aria-label={config.label()}
				disabled={!config.enabled(message)}
				{...props}
				onclick={() => runAction(message, config)}
			>
				<config.icon />
			</Button>
		{/snippet}
	</TooltipTrigger>
{/snippet}
