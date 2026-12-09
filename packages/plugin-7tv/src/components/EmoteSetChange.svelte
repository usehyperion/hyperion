<script lang="ts">
	import type { PluginUi, User } from "@usehyperion/plugin";

	interface Props {
		name?: string;
		actor: User;
		ui: PluginUi;
	}

	const { name, actor, ui }: Props = $props();
</script>

<ui.Username user={actor} />

{#if name}
	changed the active emote set to
	<span class="font-medium text-fg">{name}</span>.
{:else}
	disabled the channel's emote set.
{/if}
