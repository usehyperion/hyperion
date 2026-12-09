<script lang="ts" module>
	import type { LinkNode } from "#lib/models/message/parse.js";
	import type { EmbedProvider } from "#lib/plugins/registry.js";

	import { embedProviders } from "#lib/plugins/registry.js";

	export type EmbedTarget =
		| { type: "plugin"; provider: EmbedProvider; data: unknown }
		| { type: "spotify"; path: string }
		| { type: "clip"; slug: string };

	export function embedOf({ url, tld }: LinkNode["data"]): EmbedTarget | null {
		for (const provider of embedProviders) {
			const data = provider.match(url);

			if (data != null) {
				return { type: "plugin", provider, data };
			}
		}

		const parts = url.pathname.split("/");

		if (tld.hostname === "open.spotify.com") {
			return { type: "spotify", path: url.pathname.replace(/\/intl-\w+\//, "/") };
		}

		if (tld.hostname === "clips.twitch.tv" && parts[1]) {
			return { type: "clip", slug: parts[1] };
		}

		// twitch.tv/<channel>/clip/<slug>
		if (tld.domain === "twitch.tv" && parts[2] === "clip" && parts[3]) {
			return { type: "clip", slug: parts[3] };
		}

		return null;
	}
</script>

<script lang="ts">
	import dayjs from "dayjs";
	import type { Snippet } from "svelte";

	import { app } from "#lib/app.svelte.js";
	import { clipQuery } from "#lib/graphql/twitch.js";
	import { IconViews } from "#lib/icons.js";
	import { log } from "#lib/log.js";
	import { pluginUi } from "#lib/plugins/ui.js";

	import EmbedCard from "./EmbedCard.svelte";

	interface Props {
		url: URL;
		target: EmbedTarget;
	}

	const { url, target }: Props = $props();

	async function fetchClip(slug: string) {
		try {
			const { clip } = await app.twitch.gql(clipQuery, { slug });
			return clip;
		} catch (error) {
			log.warn("Failed to fetch clip embed", error);
			return null;
		}
	}

	function formatClipLength(seconds: number) {
		const m = Math.floor(seconds / 60);
		const s = seconds % 60;

		return `${m}:${s.toString().padStart(2, "0")}`;
	}
</script>

{#if target.type === "plugin"}
	<target.provider.component {url} data={target.data} ui={pluginUi} />
{:else if target.type === "spotify"}
	<div
		class="embed w-full max-w-100 overflow-hidden rounded-lg border bg-surface-1"
		data-type="spotify"
	>
		<iframe
			class="block"
			title="Spotify Web Player"
			src="https://open.spotify.com/embed{target.path}"
			width="100%"
			height="80"
			allow="clipboard-write"
			sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
		></iframe>
	</div>
{:else}
	{#await fetchClip(target.slug) then clip}
		{#if clip}
			{#snippet clipMedia()}
				<img
					class="h-full w-auto object-cover"
					src={clip.thumbnailURL}
					alt={clip.title}
					decoding="async"
				/>

				<div
					class="absolute right-1.5 bottom-1.5 rounded bg-black/75 px-1 py-0.5
						text-caption font-medium text-white tabular-nums"
				>
					{formatClipLength(clip.durationSeconds)}
				</div>
			{/snippet}

			{#snippet clipBody()}
				<span class="truncate font-medium" title={clip.title}>
					{clip.title}
				</span>

				{#snippet clipMeta()}
					<span class="truncate">by {clip.curator?.displayName}</span>

					<span class="text-line">&bullet;</span>

					<span class="flex shrink-0 items-center gap-1">
						<IconViews />
						{clip.viewCount}
					</span>

					<span class="text-line">&bullet;</span>

					<span class="shrink-0">{dayjs(clip.createdAt).format("MMM D, YYYY")}</span>
				{/snippet}

				{@render meta(clipMeta)}
			{/snippet}

			<EmbedCard href={clip.url} label={clip.title} type="clip" media={clipMedia}>
				{@render clipBody()}
			</EmbedCard>
		{/if}
	{/await}
{/if}

{#snippet meta(children: Snippet)}
	<div class="flex items-center gap-1.5 text-detail text-fg-muted">
		{@render children()}
	</div>
{/snippet}
