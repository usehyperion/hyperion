<script lang="ts">
	import dayjs from "dayjs";

	import type { Channel } from "#lib/models/channel.svelte.ts";
	import Popover from "#lib/components/ui/Popover.svelte";
	import { IconCategory, IconChannels, IconExpand, IconPopout, IconUptime } from "#lib/icons.ts";
	import { everyMinute } from "#lib/util/clock.ts";

	interface Props {
		channel: Channel;
		anchor?: HTMLElement | null;
	}

	const { channel, anchor }: Props = $props();

	const stream = $derived(channel.stream);
	const username = $derived(channel.user.username);
	const imageUrl = $derived(stream.live ? stream.thumbnailUrl : stream.offlineImageUrl);

	const lastLive = $derived.by(() => {
		if (!stream.startedAt) {
			return "Offline";
		}

		return `Last stream started ${dayjs(stream.startedAt).from(everyMinute.now)}`;
	});
</script>

<Popover
	class="w-[calc(var(--anchor-width)-1rem)]"
	{anchor}
	side="bottom"
	align="center"
	sideOffset={4}
	aria-label="Stream info"
>
	{#snippet trigger(props)}
		<button
			{...props}
			title={stream.title}
			class="stream-title flex h-6 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control px-1.5 text-left control-focus transition-colors hover:bg-surface-3 aria-expanded:bg-surface-3"
			type="button"
			aria-label="Stream info: {stream.title}"
		>
			<span class={["truncate", stream.live ? "text-fg" : "text-fg-muted"]}>
				{stream.title}
			</span>

			<IconExpand class="ms-auto size-3 shrink-0 text-fg-faint" aria-hidden="true" />
		</button>
	{/snippet}

	<div class="@container">
		<div class="flex flex-col gap-2 @md:flex-row @md:items-start">
			<a
				class="group relative block w-full shrink-0 overflow-hidden rounded-control border border-line bg-surface-2 control-focus @md:w-56"
				href="https://www.twitch.tv/{username}"
				target="_blank"
				rel="noopener noreferrer"
				draggable="false"
				aria-label="{stream.live ? 'Watch' : 'Open'} {username} on Twitch"
				data-bare
			>
				{#if imageUrl}
					<img
						class="aspect-video w-full object-cover"
						src={imageUrl}
						alt=""
						width="640"
						height="360"
						loading="lazy"
						decoding="async"
						draggable="false"
					/>
				{:else}
					<div
						class="stream-thumbnail-placeholder flex aspect-video w-full flex-col items-center justify-center gap-1.5 text-detail text-fg-faint"
						aria-hidden="true"
					>
						<IconChannels class="size-6" />
						{stream.live ? "No preview" : "Offline"}
					</div>
				{/if}

				<span
					class="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/50 text-detail font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
					aria-hidden="true"
				>
					<IconPopout class="size-4" />
					{stream.live ? "Watch" : "Open"} on Twitch
				</span>
			</a>

			<div class="min-w-0 space-y-2">
				<p class="text-body font-medium wrap-break-word">{stream.title}</p>

				{#if stream.game}
					<div class="flex items-center gap-1 text-detail text-accent">
						<IconCategory class="shrink-0" />

						{#if stream.game.slug}
							<a
								class="truncate hover:underline"
								title={stream.game.name}
								href="https://www.twitch.tv/directory/category/{stream.game.slug}"
								target="_blank"
								rel="noopener noreferrer"
								data-bare
							>
								{stream.game.name}
							</a>
						{:else}
							<span class="truncate">{stream.game.name}</span>
						{/if}
					</div>
				{/if}

				{#if !stream.live}
					<div class="flex items-center gap-1 text-detail text-fg-muted">
						<IconUptime class="shrink-0 text-fg-faint" aria-hidden="true" />

						<span
							title={stream.startedAt
								? dayjs(stream.startedAt).format("LLL")
								: undefined}
						>
							{lastLive}
						</span>
					</div>
				{/if}

				{@render tags()}
			</div>
		</div>
	</div>
</Popover>

{#snippet tags()}
	{#if stream.tags.length}
		<ul class="flex flex-wrap gap-1">
			{#each stream.tags as tag}
				<li>
					<a
						class="block rounded-full bg-surface-2 px-2 py-0.5 text-caption text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
						href="https://www.twitch.tv/directory/all/tags/{tag}"
						target="_blank"
						rel="noopener noreferrer"
						data-bare
					>
						{tag}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}
