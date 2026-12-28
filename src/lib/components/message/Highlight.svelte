<script lang="ts">
	import type { Snippet } from "svelte";
	import CaseSensitive from "~icons/local/case-sensitive";
	import Regex from "~icons/local/regex";
	import WholeWord from "~icons/local/whole-word";

	import type {
		HighlightConfig,
		HighlightType,
		KeywordHighlightConfig,
	} from "#lib/chat/highlights.ts";
	import { HIGHLIGHTS, KEYWORD_HIGHLIGHT } from "#lib/chat/highlights.ts";
	import { cn } from "#lib/util/styles.ts";

	type Props = {
		children: Snippet;
		class?: string;
	} & (
		| {
				type: HighlightType;
				config: HighlightConfig;
				info?: string;
		  }
		| {
				type: "custom";
				config: KeywordHighlightConfig;
				info?: never;
		  }
	);

	const { children, class: className, type, config, info }: Props = $props();

	const decoration = $derived(type === "custom" ? KEYWORD_HIGHLIGHT : HIGHLIGHTS[type]);
</script>

{#if config.style === "background"}
	<div
		class={cn("highlight bg-(--highlight)/30", className)}
		data-type={type}
		data-style={config.style}
		style:--highlight={config.color}
	>
		{@render children()}
	</div>
{:else if config.style === "default" || config.style === "compact"}
	<div
		class={cn("highlight mx-1 my-0.5 overflow-hidden rounded-control border", className)}
		data-type={type}
		data-style={config.style}
		style:border-color={config.color}
	>
		{#if config.style === "default"}
			<div
				class="highlight-header flex items-center bg-surface-2 px-1.75 py-1.5 text-detail font-medium"
			>
				<div class="flex gap-1.5">
					<decoration.icon class="first-line-icon [--icon-size:--spacing(4)]" />

					{decoration.label}

					{#if info}
						({info})
					{/if}
				</div>

				{#if type === "custom"}
					<div class="ml-auto flex items-center gap-2">
						{#if config.matchCase}
							<CaseSensitive class="size-4" />
						{/if}

						{#if config.wholeWord}
							<WholeWord class="size-4" />
						{/if}

						{#if config.regex}
							<Regex class="size-4" />
						{/if}
					</div>
				{/if}
			</div>
		{/if}

		{@render children()}
	</div>
{/if}
