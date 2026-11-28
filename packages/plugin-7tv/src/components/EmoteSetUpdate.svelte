<script lang="ts">
	import type { Emote, PluginUi, User } from "@usehyperion/plugin";

	interface Props {
		action: "added" | "removed" | "renamed";
		oldName?: string;
		emote: Emote;
		actor: User;
		ui: PluginUi;
	}

	const { action, oldName, emote, actor, ui }: Props = $props();
</script>

<ui.Username user={actor} />

{#if action === "renamed"}
	renamed <span class="font-medium text-fg">{oldName}</span> to
	<span class="font-medium text-fg">{emote.displayName}</span>
{:else}
	{action} an emote:
	<span class="font-medium text-fg">{emote.displayName}</span>
{/if}

<ui.Emote {emote} />
