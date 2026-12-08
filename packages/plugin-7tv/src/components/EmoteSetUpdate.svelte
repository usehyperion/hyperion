<script lang="ts">
	import type { PluginUi, User } from "@usehyperion/plugin";

	import type { EmoteUpdate } from "../types";

	type Props = EmoteUpdate & {
		actor: User;
		ui: PluginUi;
	};

	const props: Props = $props();

	// Prop split here is necessary for type narrowing
	const { emote, actor, ui } = $derived(props);
</script>

<ui.Username user={actor} />

{#if props.action === "renamed"}
	renamed <span class="font-medium text-fg">{props.oldName}</span> to
	<span class="font-medium text-fg">{emote.displayName}</span>
{:else}
	{props.action} an emote:
	<span class="font-medium text-fg">{emote.displayName}</span>
{/if}

<ui.Emote {emote} />
