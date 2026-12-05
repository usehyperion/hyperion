<script lang="ts">
	import type { Stream } from "#lib/models/stream.svelte.js";

	import { IconCategory, IconExpand, IconPopout } from "#lib/icons.js";

	import Popover from "../ui/Popover.svelte";

	interface Props {
		stream: Stream;
		username: string;
		anchor?: HTMLElement | null;
	}

	const { stream, username, anchor }: Props = $props();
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
			<span class="truncate text-fg">{stream.title}</span>

			<IconExpand class="ms-auto size-3 shrink-0 text-fg-faint" aria-hidden="true" />
		</button>
	{/snippet}

	<div class="@container">
		<div class="flex flex-col gap-2 @md:flex-row @md:items-start">
			{#if stream.thumbnailUrl}
				<a
					class="group relative block w-full shrink-0 overflow-hidden rounded-control border border-line bg-surface-2 control-focus @md:w-56"
					href="https://www.twitch.tv/{username}"
					target="_blank"
					rel="noopener noreferrer"
					draggable="false"
					aria-label="Watch {username} on Twitch"
					data-bare
				>
					<img
						class="aspect-video w-full object-cover"
						src={stream.thumbnailUrl}
						alt=""
						width="640"
						height="360"
						loading="lazy"
						decoding="async"
						draggable="false"
					/>

					<span
						class="absolute inset-0 flex items-center justify-center gap-1.5 bg-black/50 text-detail font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
						aria-hidden="true"
					>
						<IconPopout class="size-4" />
						Watch on Twitch
					</span>
				</a>
			{/if}

			<div class="min-w-0 space-y-2">
				<p class="text-body font-medium wrap-break-word">{stream.title}</p>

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
