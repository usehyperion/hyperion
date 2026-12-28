<script lang="ts">
	import { DialogClose } from "@ui-sdk/svelte/dialog";
	import { onDestroy } from "svelte";

	import type { ChannelSuggestion } from "#lib/graphql/twitch.ts";
	import type { Channel } from "#lib/models/channel.svelte.ts";
	import type { RecentSearch } from "#lib/shell/stores.ts";
	import { app } from "#lib/app.svelte.ts";
	import {
		IconChannels,
		IconClose,
		IconDelete,
		IconJoin,
		IconLoading,
		IconRecent,
	} from "#lib/icons.ts";
	import { log } from "#lib/log.ts";
	import { closeDialog, dialogs } from "#lib/shell/dialog.ts";
	import { storage } from "#lib/shell/stores.ts";
	import { debounce } from "#lib/util/index.ts";
	import { latest } from "#lib/util/resource.ts";
	import { cn } from "#lib/util/styles.ts";

	import Avatar from "./ui/Avatar.svelte";
	import Button from "./ui/Button.svelte";
	import Dialog from "./ui/Dialog.svelte";

	type Filter = "all" | "live";

	const filters: { key: Filter; label: string }[] = [
		{ key: "all", label: "All" },
		{ key: "live", label: "Live" },
	];

	const request = latest();
	const suggest = debounce(search, 300);

	let value = $state("");
	let filter = $state<Filter>("all");
	let loading = $state(false);
	let searching = $state(false);
	let error = $state<string | null>(null);
	let suggestions = $state<ChannelSuggestion[]>([]);

	const isSearch = $derived(!!value.trim());

	const rows = $derived.by(() => {
		if (!isSearch) {
			return storage.state.recentSearches;
		}

		const base = suggestions.map(toRow);

		return filter === "live" ? base.filter((r) => r.isLive) : base;
	});

	// Back to the first row whenever the list changes underneath it.
	let active = $derived.by(() => {
		void rows;
		return 0;
	});

	onDestroy(cancelSearch);

	function toRow(suggestion: ChannelSuggestion): RecentSearch {
		return {
			id: suggestion.id,
			login: suggestion.user?.login ?? "",
			displayName: suggestion.user?.displayName ?? "",
			profileImageURL: suggestion.profileImageURL ?? "",
			isLive: suggestion.isLive,
			streamTitle: suggestion.user?.stream?.title ?? null,
		};
	}

	async function search(query: string) {
		error = null;

		const signal = request.next();

		if (!query.trim()) {
			suggestions = [];
			searching = false;
			return;
		}

		searching = true;

		try {
			const channels = await app.channels.search(query, signal);

			if (signal.aborted) {
				return;
			}

			suggestions = channels;
		} catch (err) {
			if (!signal.aborted) {
				error = err instanceof Error ? err.message : String(err);
			}
		} finally {
			if (!signal.aborted) {
				searching = false;
			}
		}
	}

	async function join(login: string, meta?: RecentSearch) {
		login = login.trim().toLowerCase();

		if (loading || !login) {
			return;
		}

		try {
			loading = true;

			const channel = await app.channels.resolveLogin(login);
			record(channel, meta);
			closeDialog(dialogs.join);

			app.open(channel).catch(log.swallow(`Failed to join ${login}`));
		} catch (err) {
			error = err instanceof Error ? err.message : "An unknown error occurred.";
		} finally {
			loading = false;
		}
	}

	function record(channel: Channel, meta?: RecentSearch) {
		const entry: RecentSearch = meta ?? {
			id: channel.id,
			login: channel.user.username,
			displayName: channel.user.displayName,
			profileImageURL: channel.user.avatarUrl,
			isLive: channel.stream.live,
			streamTitle: channel.stream.live ? channel.stream.title : null,
		};

		const recents = storage.state.recentSearches.filter((r) => r.id !== entry.id);
		recents.unshift(entry);

		storage.state.recentSearches = recents.slice(0, 6);
	}

	function removeRecent(event: MouseEvent, id: string) {
		event.stopPropagation();
		storage.state.recentSearches = storage.state.recentSearches.filter((r) => r.id !== id);
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === "ArrowDown") {
			event.preventDefault();

			if (rows.length) {
				active = (active + 1) % rows.length;
			}
		} else if (event.key === "ArrowUp") {
			event.preventDefault();

			if (rows.length) {
				active = (active - 1 + rows.length) % rows.length;
			}
		} else if (event.key === "Enter") {
			event.preventDefault();
			const row = rows[active];

			if (row) {
				join(row.login, row);
			} else if (value.trim()) {
				join(value);
			}
		}
	}

	function cancelSearch() {
		suggest.cancel();
		request.abort();
	}

	function reset() {
		cancelSearch();

		value = "";
		filter = "all";
		error = null;
		suggestions = [];
		searching = false;
		active = 0;
	}
</script>

<Dialog
	id={dialogs.join}
	class="join-dialog max-w-xl"
	bodyClass="gap-0 p-0"
	aria-label="Search channels"
	onOpenChangeComplete={(open) => {
		if (!open) reset();
	}}
>
	<div class="flex flex-col">
		<div class="join-search flex items-center gap-2 border-b border-line px-3 py-2">
			<!-- svelte-ignore a11y_autofocus -- palette should be typeable on open -->
			<input
				class="h-control w-full bg-transparent text-body outline-none placeholder:text-fg-faint"
				autocapitalize="off"
				autocomplete="off"
				autocorrect="off"
				autofocus
				spellcheck="false"
				placeholder="Search..."
				aria-invalid={error != null}
				{onkeydown}
				bind:value={
					() => value,
					(next) => {
						value = next;
						suggest(next);
					}
				}
			/>

			{#if searching || loading}
				<IconLoading class="size-4 shrink-0 animate-spin text-fg-muted" />
			{/if}

			<DialogClose>
				{#snippet render({ props })}
					<Button {...props} class="-me-1" size="icon" variant="ghost" aria-label="Close">
						<IconClose class="size-4" />
					</Button>
				{/snippet}
			</DialogClose>
		</div>

		<div class="join-filters flex items-center border-b border-line px-1 text-detail">
			{#each filters as { key, label } (key)}
				<button
					class={cn(
						"join-filter -mb-px border-b px-2 py-2 font-medium -outline-offset-2 transition-colors",
						filter === key
							? "border-fg text-fg"
							: "border-transparent text-fg-muted hover:text-fg",
					)}
					type="button"
					data-active={filter === key || undefined}
					onclick={() => (filter = key)}
				>
					{label}
				</button>
			{/each}
		</div>

		<div class="max-h-96 min-h-32 overflow-y-auto p-1">
			{#if error}
				<p class="px-2 py-1.5 text-detail text-danger">{error}</p>
			{/if}

			{#if rows.length}
				<div class="section-label flex items-center gap-1.5 px-2 pt-2 pb-1">
					{#if isSearch}
						<IconChannels class="size-4" />
						Channels
					{:else}
						<IconRecent class="size-4" />
						Recent searches
					{/if}
				</div>

				{#each rows as item, index (item.id)}
					<!-- svelte-ignore a11y_no_static_element_interactions -- keyboard nav lives on the search input -->
					<div
						class={cn(
							"join-result group flex items-center rounded-sm transition-colors",
							active === index ? "bg-surface-3" : "hover:bg-tint",
						)}
						data-active={active === index || undefined}
						data-live={(isSearch && item.isLive) || undefined}
						onmouseenter={() => (active = index)}
					>
						<button
							class="flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-1.5 text-left -outline-offset-2"
							type="button"
							onclick={() => join(item.login, item)}
						>
							<Avatar
								class="size-7 shrink-0"
								src={item.profileImageURL}
								alt={item.displayName}
							/>

							<div class="w-full min-w-0 flex-1">
								<span class="font-semibold">{item.displayName}</span>

								{#if isSearch && item.streamTitle}
									<p
										class="truncate text-detail text-fg-muted"
										title={item.streamTitle}
									>
										{item.streamTitle}
									</p>
								{/if}
							</div>

							{#if isSearch && item.isLive}
								<span class="flex items-center gap-1.5 text-danger">
									<span
										class="status-dot size-1.5 animate-pulse rounded-full bg-current"
									></span>
									<span class="text-detail font-medium">Live</span>
								</span>
							{/if}
						</button>

						{#if isSearch}
							<IconJoin class="mr-2 size-3.5 shrink-0 text-fg-muted" />
						{:else}
							<Button
								class="mr-1 opacity-0 transition-[opacity,background-color,color] group-hover:opacity-100 focus-visible:opacity-100"
								size="icon-sm"
								variant="ghost"
								aria-label="Remove from recent searches"
								onclick={(event) => removeRecent(event, item.id)}
							>
								<IconDelete />
							</Button>
						{/if}
					</div>
				{/each}
			{:else if searching}
				<p class="flex items-center gap-2 px-2 py-8 text-detail text-fg-muted">
					<IconLoading class="size-3 animate-spin" />
					Searching&hellip;
				</p>
			{:else if isSearch}
				<p class="px-2 py-8 text-center text-detail text-fg-muted">No channels found.</p>
			{:else}
				<p class="px-2 py-8 text-center text-detail text-fg-muted">
					Search for a channel to join.
				</p>
			{/if}
		</div>
	</div>
</Dialog>
