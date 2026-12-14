<script lang="ts">
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import { IconGuests } from "#lib/icons.ts";
	import { useSidebar } from "#lib/shell/sidebar.svelte.ts";

	import Avatar from "../ui/Avatar.svelte";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();

	const sidebar = useSidebar();
</script>

<div class="relative size-8 shrink-0">
	<Avatar
		class={[
			"channel-icon ease size-8 transition-opacity duration-200",
			sidebar.collapsed && "opacity-0",
			!channel.stream.live && "grayscale",
		]}
		src={channel.user.avatarUrl}
		alt={channel.user.displayName}
		width="150"
		height="150"
		draggable="false"
	/>

	{#if !sidebar.collapsed && channel.stream.guests.size}
		<div
			class="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-surface-2 ring-1 ring-line"
		>
			<IconGuests class="size-3" />
		</div>
	{/if}
</div>
