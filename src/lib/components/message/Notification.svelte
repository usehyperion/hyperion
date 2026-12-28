<script lang="ts">
	import Username from "#lib/components/user/Username.svelte";
	import { IconAnnouncement, IconBitsBadge, IconCharity, IconWatchStreak } from "#lib/icons.ts";
	import { UserMessage } from "#lib/models/message/user-message.svelte.ts";

	import Callout from "./Callout.svelte";
	import Message from "./Message.svelte";
	import Sub from "./Sub.svelte";

	interface Props {
		message: UserMessage;
	}

	const { message }: Props = $props();

	const colors = $derived<Record<string, string[]>>({
		PRIMARY: [message.source.user.color, message.source.user.color],
		BLUE: ["#00d6d6", "#9146ff"],
		GREEN: ["#00db84", "#57bee6"],
		ORANGE: ["#ffb31a", "#e0e000"],
		PURPLE: ["#9146ff", "#ff75e6"],
	});

	function formatCurrency(value: number, code: string) {
		const formatter = new Intl.NumberFormat(navigator.languages, {
			style: "currency",
			currency: code,
		});

		return formatter.format(value);
	}
</script>

{#if message.event}
	{const event = $derived(message.event)}

	{#if event.type === "announcement"}
		{const stops = $derived(colors[event.color] ?? colors.PRIMARY)}

		<div
			class="notification my-0.5 border-x-4 [border-image-slice:1]"
			data-type={event.type}
			data-color={event.color}
			style:--user-color={message.author.color}
			style:border-image-source="linear-gradient({stops[0]}, {stops[1]})"
		>
			<div
				class="notification-header flex items-center gap-1.5 bg-surface-2 px-2 py-1.5 text-detail font-medium"
			>
				<IconAnnouncement class="size-3 -scale-x-100" /> Announcement
			</div>

			<div class="notification-body bg-tint p-2">
				<Message {message} />
			</div>
		</div>
	{:else if event.type === "sub_or_resub" || event.type === "sub_mystery_gift" || event.type === "sub_gift" || event.type === "prime_paid_upgrade" || event.type === "gift_paid_upgrade"}
		<Sub {message} sub={event} />
	{:else}
		<Callout
			class="notification"
			color={message.source.user.color}
			data-type={event.type}
			--user-color={message.author.color}
		>
			{#if event.type === "bits_badge_tier"}
				<div class="flex gap-1.5">
					<IconBitsBadge class="first-line-icon" />

					<p>
						<Username user={message.author} />
						unlocked the {event.threshold} bits badge!
					</p>
				</div>

				{@render text()}
			{:else if event.type === "charity_donation"}
				{const amount = $derived(event.donation_amount / 10 ** event.exponent)}

				<div class="flex gap-1.5">
					<IconCharity class="first-line-icon" />

					<div class="flex flex-col gap-0.5">
						<Username user={message.author} />

						<p>
							Donated <span class="font-medium">
								{formatCurrency(amount, event.donation_currency)}
							</span>
							to {event.charity_name}!
						</p>
					</div>
				</div>
			{:else if event.type === "standard_pay_forward"}
				{const gifter = $derived(message.channel.viewers.get(event.prior_gifter.id))}
				{const recipient = $derived(message.channel.viewers.get(event.recipient.id))}

				<p>
					<Username user={message.author} />
					is paying forward the gifted sub they received from

					{#if event.is_prior_gifter_anonymous}
						an anonymous gifter
					{:else}
						<Username user={gifter?.user} name={event.prior_gifter.name} />
					{/if} to

					<Username user={recipient?.user} name={event.recipient.name} />!
				</p>
			{:else if event.type === "community_pay_forward"}
				{const gifter = $derived(message.channel.viewers.get(event.gifter.id))}

				<p>
					<Username user={message.author} />
					is paying forward the gifted sub they received from

					<Username user={gifter?.user} name={event.gifter.name} />!
				</p>
			{:else if event.type === "raid"}
				<p class="inline">
					<Username user={message.author} />
					is raiding with {event.viewer_count}
					{event.viewer_count > 1 ? "viewers" : "viewer"}!
				</p>
			{:else if event.type === "unraid"}
				<p class="inline">
					<Username user={message.author} /> canceled the raid.
				</p>
			{:else if event.type === "one_tap_gift_redeemed"}
				<p>
					<Username user={message.author} /> redeemed
					<img
						class="mx-1 inline"
						title={event.gift_id}
						src="https://d3aqoihi2n8ty8.cloudfront.net/one-tap/{event.gift_id}/i/2.png"
						alt={event.gift_id}
						width="28"
						height="28"
						decoding="async"
						loading="lazy"
					/>
					for <span class="font-medium">{event.bits}</span> bits!
				</p>
			{:else if event.type === "watch_streak"}
				<div class="flex gap-1.5">
					<IconWatchStreak class="first-line-icon" />

					<p>
						<Username user={message.author} />
						reached a <span class="font-medium">{event.streak}-stream</span> watch streak!
					</p>
				</div>

				{@render text()}
			{:else}
				<p>{message.systemMessage}</p>

				{@render text()}
			{/if}
		</Callout>
	{/if}
{/if}

{#snippet text()}
	{#if message.text}
		<div class="mt-2">
			<Message {message} />
		</div>
	{/if}
{/snippet}
