<script lang="ts">
	import "../styles/app.css";
	import { HotkeysProvider } from "@tanstack/svelte-hotkeys";
	import { invoke } from "@tauri-apps/api/core";
	import { onMount } from "svelte";

	import EmoteTooltip, { provideEmoteTooltip } from "#lib/components/emote/EmoteTooltip.svelte";
	import TitleBar from "#lib/components/TitleBar.svelte";
	import HintTooltip, { provideHintTooltip } from "#lib/components/ui/HintTooltip.svelte";
	import UserCard, { provideUserCard } from "#lib/components/user/UserCard.svelte";
	import { log } from "#lib/log.ts";
	import { applyChatSpacing, settings } from "#lib/settings.ts";
	import { applyMode } from "#lib/shell/mode.svelte.ts";
	import { injectTheme } from "#lib/shell/themes.ts";

	const { children } = $props();

	const emoteTooltip = provideEmoteTooltip();
	const hintTooltip = provideHintTooltip();
	const userCard = provideUserCard();

	onMount(() => {
		// The root load has resolved by the time this mounts, so the splash can
		// be removed
		const splash = document.getElementById("splash");

		void splash
			?.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: 150,
				easing: "ease-out",
				fill: "forwards",
			})
			.finished.then(() => splash.remove());

		addEventListener("error", onError);
		addEventListener("unhandledrejection", onRejection);

		return () => {
			removeEventListener("error", onError);
			removeEventListener("unhandledrejection", onRejection);
		};
	});

	$effect(() => {
		invoke("update_log_level", { level: settings.state["advanced.logs.level"] });
	});

	$effect(() => {
		applyMode();
	});

	$effect(() => {
		applyChatSpacing();
	});

	$effect(() => {
		injectTheme(settings.state["appearance.theme"]);
	});

	function onError(event: ErrorEvent) {
		if (event.message.startsWith("ResizeObserver loop")) {
			event.preventDefault();
			return;
		}

		log.error(`[${event.filename}@${event.lineno}:${event.colno}] ${event.message}`);
	}

	function onRejection(event: PromiseRejectionEvent) {
		log.error("Unhandled promise rejection", event.reason);

		if (event.reason instanceof AggregateError) {
			for (const error of event.reason.errors) {
				log.error("Caused by", error);
			}
		}
	}
</script>

<div class="app-window flex h-screen flex-col overflow-hidden">
	<TitleBar />

	<HotkeysProvider
		defaultOptions={{
			hotkey: {
				requireReset: true,
			},
		}}
	>
		{@render children()}
	</HotkeysProvider>
</div>

<EmoteTooltip controller={emoteTooltip} />
<HintTooltip controller={hintTooltip} />
<UserCard card={userCard} />
