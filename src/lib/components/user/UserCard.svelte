<script lang="ts" module>
	import { createPopoverController } from "@ui-sdk/svelte/popover";
	import { createContext } from "svelte";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import type { User } from "#lib/models/user.svelte.ts";
	import { openPopout } from "#lib/shell/popout.ts";

	import UserCardPopout from "./UserCardPopout.svelte";

	interface Target {
		user: User;
		channel: Channel;
	}

	export class UserCardState {
		public readonly controller = createPopoverController();
		public target = $state.raw<Target | null>(null);

		public open(user: User, channel: Channel, anchor: HTMLElement) {
			this.target = { user, channel };
			void this.controller.open({ anchor });
		}
	}

	export const [getUserCard, setUserCard] = createContext<UserCardState>();

	export function provideUserCard() {
		return setUserCard(new UserCardState());
	}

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
	import { app } from "#lib/app.svelte.ts";
	import Popover from "#lib/components/ui/Popover.svelte";

	import UserCardBody from "./UserCardBody.svelte";

	interface Props {
		card: UserCardState;
	}

	const { card }: Props = $props();

	function popout({ user, channel }: Target) {
		card.controller.close();
		openUserCardPopout(user, channel);
	}

	function split({ user, channel }: Target) {
		card.controller.close();
		void app.openUserCard(user, channel);
	}
</script>

<Popover
	class="user-card w-sm overflow-hidden p-0"
	controller={card.controller}
	aria-label={card.target?.user.displayName}
>
	{#if card.target}
		{const target = $derived(card.target)}

		{#key target}
			<UserCardBody
				user={target.user}
				channel={target.channel}
				onpopout={() => popout(target)}
				onsplit={() => split(target)}
			/>
		{/key}
	{/if}
</Popover>
