<script lang="ts" module>
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import type { User } from "#lib/models/user.svelte.ts";
	import { openPopout } from "#lib/shell/popout.ts";

	import UserCardPopout from "./UserCardPopout.svelte";

	export function openUserCardPopout(user: User, channel: Channel) {
		openPopout(
			UserCardPopout,
			{ user, channel },
			{
				title: user.displayName,
				width: 400,
				height: 600,
				key: `user-card:${user.id}:${channel.id}`,
			},
		);
	}
</script>

<script lang="ts">
	import type { PopoverController } from "@ui-sdk/svelte/popover";

	import Popover from "#lib/components/ui/Popover.svelte";
	import { MessageHistory } from "#lib/models/message-history.svelte.ts";

	import UserCardBody from "./UserCardBody.svelte";

	interface Props {
		controller: PopoverController;
		user: User;
		channel: Channel;
		anchor?: HTMLElement | null;
		onclose?: () => void;
	}

	const { controller, user, channel, anchor, onclose }: Props = $props();

	const viewer = $derived(channel.viewers.get(user.id));
	const history = $derived(viewer && new MessageHistory(viewer));

	function handlePopout() {
		controller.close();
		openUserCardPopout(user, channel);
	}
</script>

<Popover
	{controller}
	{anchor}
	class="user-card w-sm overflow-hidden p-0"
	aria-label={user.displayName}
	onOpenChangeComplete={(open) => {
		if (!open) onclose?.();
	}}
>
	<UserCardBody {user} {channel} {history} onpopout={handlePopout} />
</Popover>
