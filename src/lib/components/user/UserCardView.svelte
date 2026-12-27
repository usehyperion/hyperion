<script lang="ts">
	import type { ViewProps } from "#lib/splits/views.ts";
	import { app } from "#lib/app.svelte.ts";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconError } from "#lib/icons.ts";
	import { log } from "#lib/log.ts";

	import UserCardBody from "./UserCardBody.svelte";

	const { tab }: ViewProps = $props();

	// svelte-ignore state_referenced_locally
	const viewer = fetchViewer(tab.data.params);

	async function fetchViewer(params: ViewProps["tab"]["data"]["params"]) {
		try {
			if (!params) {
				throw new Error("Missing user and channel");
			}

			const channel = await app.channels.fetchUnlisted(params.channel);
			return await channel.viewers.fetch(params.user);
		} catch (error) {
			log.error("Failed to load user card", error);
			throw error;
		}
	}
</script>

{#await viewer then { user, channel }}
	<div class="flex h-full flex-col overflow-y-auto bg-surface-1">
		<UserCardBody {user} {channel} fill />
	</div>
{:catch}
	<Empty
		class="h-full"
		icon={IconError}
		title="User unavailable"
		description="This user couldn't be loaded."
	/>
{/await}
