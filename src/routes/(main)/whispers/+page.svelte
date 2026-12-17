<script lang="ts">
	import dayjs from "dayjs";

	import { resolve } from "$app/paths";

	import { app } from "#lib/app.svelte.ts";
	import Avatar from "#lib/components/ui/Avatar.svelte";
	import Empty from "#lib/components/ui/Empty.svelte";
	import { IconWhispers } from "#lib/icons.ts";
	import { everyMinute } from "#lib/util/clock.ts";

	const { data } = $props();

	const whispers = $derived(
		[...data.whispers]
			.filter(([, whisper]) => whisper.latest)
			.toSorted(
				([, a], [, b]) =>
					(b.latest?.createdAt.getTime() ?? 0) - (a.latest?.createdAt.getTime() ?? 0),
			),
	);

	const unread = $derived(app.user?.unreadWhispers ?? 0);
</script>

<div class="h-full overflow-y-auto">
	{#if whispers.length}
		<div class="mx-auto w-full max-w-3xl pb-6">
			<header class="flex items-baseline gap-2 p-4">
				<h1 class="text-title font-semibold">Whispers</h1>

				{#if unread}
					<span class="text-body text-fg-muted tabular-nums">{unread} unread</span>
				{/if}
			</header>

			<ul class="whisper-list divide-y border-y">
				{#each whispers as [id, whisper] (id)}
					{const message = $derived(whisper.latest!)}
					{const sender = $derived(whisper.sender)}

					<li>
						<a
							class="whisper-list-item flex items-center gap-3 px-4 py-3 transition-colors hover:bg-tint focus-visible:bg-tint focus-visible:outline-2 focus-visible:-outline-offset-2"
							data-unread={whisper.unread > 0 || undefined}
							href={resolve("/(main)/whispers/[id]", { id })}
						>
							{#if sender.avatarUrl}
								<Avatar
									class="size-10 shrink-0 bg-surface-2"
									src={sender.avatarUrl}
									alt=""
									width="40"
									height="40"
								/>
							{:else}
								<div class="size-10 shrink-0 rounded-full bg-surface-2"></div>
							{/if}

							<div class="flex min-w-0 flex-1 flex-col gap-0.5">
								<div class="flex items-baseline gap-3">
									<span
										class="username truncate font-semibold"
										style={sender.style}
									>
										{sender.displayName}
									</span>

									<time
										class={[
											"ml-auto shrink-0 text-detail tabular-nums",
											whisper.unread ? "text-fg" : "text-fg-muted",
										]}
										datetime={message.createdAt.toISOString()}
									>
										{dayjs(message.createdAt).from(everyMinute.now)}
									</time>
								</div>

								<div class="flex items-center gap-3">
									<p
										class={[
											"truncate text-body",
											whisper.unread
												? "font-medium text-fg"
												: "text-fg-muted",
										]}
									>
										{#if message.user.id === app.user?.id}
											<span class="font-normal text-fg-muted"> You: </span>
										{/if}

										{message.text}
									</p>

									{#if whisper.unread}
										<span
											class="unread-count ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-danger px-1.5 text-caption font-semibold text-fg-inverse tabular-nums"
										>
											{whisper.unread > 9 ? "9+" : whisper.unread}
											<span class="sr-only">unread</span>
										</span>
									{/if}
								</div>
							</div>
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{:else}
		<Empty
			class="h-full"
			icon={IconWhispers}
			title="No whispers"
			description="Any whispers you receive will appear here."
		/>
	{/if}
</div>
