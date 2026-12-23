<script lang="ts">
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import Avatar from "#lib/components/ui/Avatar.svelte";
	import { IconGuests } from "#lib/icons.ts";

	interface Props {
		channel: Channel;
	}

	const { channel }: Props = $props();
</script>

<div class="relative size-8 shrink-0">
	<Avatar
		class={[
			"channel-icon ease size-8 transition-opacity duration-200 group-data-[collapsed=true]:opacity-0",
			!channel.stream.live && "grayscale",
		]}
		src={channel.user.avatarUrl}
		alt={channel.user.displayName}
		width="150"
		height="150"
		draggable="false"
	/>

	{#if channel.stream.guests.size}
		<div
			class="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-surface-2 ring-1 ring-line group-data-[collapsed=true]:hidden"
		>
			<IconGuests class="size-3" />
		</div>
	{/if}
</div>
