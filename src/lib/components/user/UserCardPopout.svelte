<script lang="ts">
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import type { User } from "#lib/models/user.svelte.ts";

	import UserCardBody from "./UserCardBody.svelte";

	interface Props {
		user: User;
		channel: Channel;
	}

	const { user, channel }: Props = $props();
</script>

<div class="flex h-screen flex-col overflow-hidden bg-surface-1">
	<UserCardBody {user} {channel} fill />
</div>
