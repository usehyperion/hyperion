<script lang="ts">
	import type { DockviewPanelApi } from "dockview";

	import { app } from "#lib/app.svelte.ts";
	import { IconClose } from "#lib/icons.ts";

	interface Props {
		api: DockviewPanelApi;
	}

	const { api }: Props = $props();

	const channel = $derived(app.channels.get(api.id));

	function close() {
		void app.closeTab(api.id);
	}

	function onauxclick(event: MouseEvent) {
		if (event.button === 1) {
			close();
		}
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="split-tab-content" {onauxclick}>
	{#if channel}
		<img
			class={["split-tab-avatar", !channel.stream.live && "grayscale"]}
			src={channel.user.avatarUrl}
			alt=""
			width="150"
			height="150"
			draggable="false"
		/>

		<span class="split-tab-name" title={channel.user.displayName}>
			{channel.user.displayName}
		</span>
	{:else}
		<span class="split-tab-name" title={api.title}>{api.title}</span>
	{/if}

	<button
		class="split-tab-close"
		type="button"
		title="Close tab"
		aria-label="Close tab"
		onpointerdown={(event) => event.stopPropagation()}
		onclick={(event) => {
			event.stopPropagation();
			close();
		}}
	>
		<IconClose aria-hidden="true" />
	</button>
</div>
