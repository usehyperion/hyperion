<script lang="ts">
	import dayjs from "dayjs";
	import { onMount } from "svelte";
	import IconTwitch from "~icons/local/twitch";

	import type { SvgComponent } from "#lib/icons.ts";
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import type { Relationship, User } from "#lib/models/user.svelte.ts";
	import DateSeparator from "#lib/components/chat/DateSeparator.svelte";
	import Message from "#lib/components/message/Message.svelte";
	import ReverseScroll from "#lib/components/ReverseScroll.svelte";
	import Avatar from "#lib/components/ui/Avatar.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import Link from "#lib/components/ui/Link.svelte";
	import {
		IconAvatarFallback,
		IconCreated,
		IconFollowing,
		IconPopout,
		IconSplitRight,
		IconSubscriber,
	} from "#lib/icons.ts";
	import { log } from "#lib/log.ts";
	import { MessageHistory } from "#lib/models/message-history.svelte.ts";
	import { deletedAppearance } from "#lib/settings.ts";

	interface Props {
		user: User;
		channel: Channel;

		/**
		 * Whether the message history fills the remaining height.
		 */
		fill?: boolean;
		onpopout?: () => void;
		onsplit?: () => void;
	}

	interface Fact {
		label: string;
		icon: SvgComponent;
		value: string;
		title?: string;
		empty?: boolean;
		filled?: boolean;
	}

	const BADGE_LIMIT = 10;

	const { user, channel, fill = false, onpopout, onsplit }: Props = $props();

	let loading = $state(false);
	let loadingHistory = $state(false);
	let showAllBadges = $state(false);

	const viewer = $derived(channel.viewers.get(user.id));
	const history = $derived(viewer && new MessageHistory(viewer));

	const relationship = $derived(user.relationships.get(channel.id));
	const messages = $derived(history?.messages ?? []);
	const profileUrl = $derived(`https://www.twitch.tv/${user.username}`);

	// A localized display name hides the login unless the name already includes it.
	const showLogin = $derived(
		user.localizedName !== null && !user.displayName.includes(user.username),
	);

	const facts = $derived<Fact[]>([
		{
			label: "Created",
			icon: IconCreated,
			...describeDate(user.createdAt, "Unknown"),
		},
		{
			label: "Following",
			icon: IconFollowing,
			...(relationship
				? describeDate(relationship.followedAt, "Not following")
				: { value: "Unknown", empty: true }),
		},
		{
			label: "Subscription",
			icon: IconSubscriber,
			...describeSubscription(relationship),
		},
	]);

	// The body is only mounted while the card is shown
	onMount(() => {
		void fetchInfo();
		void loadHistory();
	});

	async function fetchInfo() {
		try {
			loading = true;

			if (user.partial) {
				await user.fetch();
			}

			if (!relationship) {
				await user.fetchRelationship(channel);
			}
		} catch (error) {
			log.error("Failed to fetch user info", error);
		} finally {
			loading = false;
		}
	}

	async function loadHistory() {
		if (!history) {
			return;
		}

		try {
			loadingHistory = true;
			await history.load();
		} catch (error) {
			log.error("Failed to load message history", error);
		} finally {
			loadingHistory = false;
		}
	}

	function describeDate(date: Date | null, fallback: string) {
		if (!date) {
			return { value: fallback, empty: true };
		}

		const day = dayjs(date);

		return {
			value: day.format("ll"),
			title: `${day.format("LL")} (${day.fromNow()})`,
		};
	}

	function describeSubscription(relationship: Relationship | undefined) {
		if (!relationship) {
			return { value: "Unknown", empty: true };
		}

		const { type, tier, months } = relationship.subscription;
		const total = months ? `${months} month${months > 1 ? "s" : ""}` : null;

		if (!tier) {
			return total
				? { value: `Lapsed · ${months} mo`, title: `Previously subscribed for ${total}` }
				: { value: "Not subscribed", empty: true };
		}

		let plan = `Tier ${tier}`;

		if (type === "prime") {
			plan = "Prime";
		} else if (type === "gift") {
			plan = `Tier ${tier} gift`;
		}

		return total
			? { value: `${plan} · ${months} mo`, title: `Subscribed for ${total}`, filled: true }
			: { value: plan, filled: true };
	}
</script>

<div class="relative isolate">
	<div
		class="user-card-banner pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 mask-[linear-gradient(to_bottom,black,transparent)] opacity-40"
		style:background-color={user.color}
		aria-hidden="true"
	>
		{#if user.bannerUrl}
			<img
				class="size-full object-cover"
				src={user.bannerUrl}
				alt=""
				loading="lazy"
				decoding="async"
				draggable="false"
			/>
		{/if}
	</div>

	<div class="user-card-header flex items-start gap-3 p-3">
		<a
			class="shrink-0 rounded-full control-focus"
			href={profileUrl}
			target="_blank"
			rel="noopener noreferrer"
			tabindex="-1"
			draggable="false"
			aria-hidden="true"
			data-bare
		>
			<Avatar
				class="user-card-avatar size-12 not-data-[loading-status=loaded]:bg-fg"
				src={user.avatarUrl}
				alt=""
				draggable="false"
			>
				{#snippet fallback()}
					<IconAvatarFallback class="size-6 text-fg-inverse" />
				{/snippet}
			</Avatar>
		</a>

		<div class="min-w-0 flex-1 space-y-1">
			<div class="min-w-0">
				<a
					class="user-card-name block w-fit max-w-full truncate text-body font-semibold hover:underline"
					title="Open {user.username} on Twitch"
					href={profileUrl}
					target="_blank"
					rel="noopener noreferrer"
					data-bare
					style={user.style}
				>
					{user.displayName}
				</a>

				{#if showLogin}
					<p class="truncate text-detail text-fg-muted">{user.username}</p>
				{/if}
			</div>

			{#if relationship?.badges.length}
				{const hidden = $derived(relationship.badges.length - BADGE_LIMIT)}
				{const badges = $derived(
					showAllBadges || hidden <= 0
						? relationship.badges
						: relationship.badges.slice(0, BADGE_LIMIT),
				)}

				<div class="user-card-badges flex flex-wrap items-center gap-1">
					{#each badges as badge (badge.id)}
						<img
							class="size-4"
							title={badge.title}
							src={badge.imageUrl}
							alt={badge.description}
						/>
					{/each}

					{#if !showAllBadges && hidden > 0}
						<button
							class="rounded-xs px-0.5 text-caption text-fg-muted control-focus transition-colors hover:text-fg"
							type="button"
							onclick={() => (showAllBadges = true)}
							aria-label="Show {hidden} more badges"
						>
							+{hidden}
						</button>
					{/if}
				</div>
			{/if}
		</div>

		<div class="-mt-1 -mr-1 flex shrink-0 items-center gap-0.5">
			<Link
				title="Open on Twitch"
				href={profileUrl}
				size="icon-sm"
				variant="ghost"
				aria-label="Open {user.username} on Twitch"
			>
				<IconTwitch class="fill-current" />
			</Link>

			{#if onsplit}
				<Button
					title="Open in split"
					size="icon-sm"
					variant="ghost"
					aria-label="Open {user.displayName} in a split"
					onclick={onsplit}
				>
					<IconSplitRight />
				</Button>
			{/if}

			{#if onpopout}
				<Button
					title="Open in new window"
					size="icon-sm"
					variant="ghost"
					aria-label="Open {user.displayName} in a new window"
					onclick={onpopout}
				>
					<IconPopout />
				</Button>
			{/if}
		</div>
	</div>

	{#if user.bio}
		<p class="user-card-bio -mt-1 px-3 pb-3 text-detail wrap-break-word text-fg-muted">
			{user.bio}
		</p>
	{/if}
</div>

<dl class="user-card-stats grid shrink-0 grid-cols-3 divide-x border-t">
	{#each facts as fact (fact.label)}
		<div class="min-w-0 px-3 py-2">
			<dt class="flex items-center gap-1 text-caption text-fg-faint">
				<fact.icon
					class={["size-3 shrink-0", fact.filled && "*:fill-current"]}
					aria-hidden="true"
				/>
				{fact.label}
			</dt>

			<dd class="mt-0.5 h-4 text-detail">
				{#if loading}
					<span class="sr-only">Loading</span>
					<span
						class="mt-0.5 block h-3 w-16 animate-pulse rounded-xs bg-surface-3"
						aria-hidden="true"
					></span>
				{:else}
					<span
						class={["block truncate", fact.empty ? "text-fg-muted" : "text-fg"]}
						title={fact.title}
					>
						{fact.value}
					</span>
				{/if}
			</dd>
		</div>
	{/each}
</dl>

{#if history && messages.length}
	<div class={["user-card-history border-t", fill ? "min-h-24 grow" : "h-48"]}>
		<ReverseScroll
			data={messages}
			showJumpButton={false}
			getKey={(message) => message.id}
			lazy={history.hasOlder}
			onloadmore={() => history.loadOlder()}
		>
			{#snippet children(message, i)}
				{const prev = $derived(messages[i - 1])}

				{#if !prev || prev.timestamp.toDateString() !== message.timestamp.toDateString()}
					<DateSeparator class="my-1" date={message.timestamp} />
				{/if}

				<div
					class="px-3 py-(--message-spacing) hover:bg-tint"
					data-deleted={deletedAppearance(message)}
				>
					<Message {message} nested />
				</div>
			{/snippet}
		</ReverseScroll>
	</div>
{:else if loadingHistory}
	<p class="border-t px-3 py-2 text-detail text-fg-muted">Loading messages...</p>
{/if}
