<script lang="ts">
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";
	import { type ComponentProps, tick } from "svelte";
	import type { KeyboardEventHandler } from "svelte/elements";

	import type { Chat } from "#lib/models/chat.svelte.js";

	import { Completer } from "#lib/chat/completer.svelte.js";
	import { CommandError } from "#lib/errors/command-error.js";
	import { IconPoll, IconPrediction } from "#lib/icons.js";
	import { dialogController, dialogs } from "#lib/shell/dialog.js";

	import EmotePicker from "../emote-picker/EmotePicker.svelte";
	import Suggestions from "../Suggestions.svelte";
	import Button from "../ui/Button.svelte";
	import InputGroup from "../ui/InputGroup.svelte";
	import ChatError from "./ChatError.svelte";
	import ChatReply from "./ChatReply.svelte";
	import Restrictions from "./Restrictions.svelte";

	const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta"]);
	const MAX_LENGTH = 500;

	interface Props extends Omit<
		ComponentProps<typeof InputGroup>,
		"value" | "ref" | "groupRef" | "start" | "end"
	> {
		chat: Chat;
	}

	const { class: className, chat, ...rest }: Props = $props();

	const chatButton = "[&_svg:not([class*='size-'])]:size-4";

	let anchor = $state<HTMLDivElement | null>(null);
	let input = $state<HTMLInputElement | null>(null);
	let completer = $state<Completer>();

	let historyIdx = $state(-1);
	let error = $state<string>("");
	let suggesting = $state(false);

	const banned = $derived(chat.channel.banned);

	$effect(() => {
		void error;

		const timeout = setTimeout(() => {
			error = "";
		}, 5000);

		return () => clearTimeout(timeout);
	});

	const send: KeyboardEventHandler<HTMLInputElement> = async (event) => {
		if (!completer || event.defaultPrevented) return;

		const input = event.currentTarget;

		if (suggesting) {
			// ui-sdk ignores shift+tab so the cycling behavior needs to be done
			// manually; kinda gross but it works.
			if (event.key === "Tab") {
				event.preventDefault();

				input.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: event.shiftKey ? "ArrowUp" : "ArrowDown",
						bubbles: true,
						cancelable: true,
					}),
				);
			}

			return;
		}

		if (event.key === "Tab") {
			event.preventDefault();
			completer.tab(event.shiftKey);
		} else if (event.key === "Escape") {
			chat.replyTarget = null;
		} else if (event.key === "ArrowUp") {
			// Keep the caret from jumping to the start of the input.
			event.preventDefault();

			if (!chat.history.length) return;

			if (historyIdx === -1) {
				historyIdx = chat.history.length - 1;
			} else if (historyIdx > 0) {
				historyIdx--;
			}

			chat.value = chat.history[historyIdx];

			await tick();
			input.setSelectionRange(chat.value.length, chat.value.length);
		} else if (event.key === "ArrowDown") {
			if (historyIdx === -1) return;

			if (historyIdx < chat.history.length - 1) {
				historyIdx++;
				chat.value = chat.history[historyIdx];
			} else {
				historyIdx = -1;
				chat.value = "";
			}

			input.setSelectionRange(chat.value.length, chat.value.length);
		} else if (event.key === "Enter") {
			event.preventDefault();

			const message = chat.value.trim();

			if (!message) return;
			if (!event.ctrlKey) chat.value = "";

			historyIdx = -1;
			chat.history.push(message);

			try {
				await chat.send(message);
			} catch (err) {
				if (err instanceof CommandError) {
					error = err.message;
				} else {
					error = "An unexpected error occurred.";
				}
			}
		} else if (completer.suggestions.length && !MODIFIER_KEYS.has(event.key)) {
			completer.reset();
		}
	};
</script>

<Suggestions
	{input}
	{anchor}
	search={(trigger, query) => completer?.suggest(trigger, query) ?? []}
	bind:open={suggesting}
/>

{#if chat.replyTarget}
	<ChatReply target={chat.replyTarget} oncancel={() => (chat.replyTarget = null)} />
{:else if error}
	<ChatError message={error} />
{/if}

<div
	class={[
		"chat-composer flex flex-col rounded-panel border border-line bg-surface-2 shadow-raised transition-[border-color,outline-color] duration-100",
		"hover:border-line-strong has-[input:focus-visible]:border-line-strong has-[input:focus-visible]:outline-[1.5px] has-[input:focus-visible]:-outline-offset-1 has-[input:focus-visible]:outline-focus",
		(chat.replyTarget || error) && "rounded-t-none",
		className,
	]}
	bind:this={anchor}
>
	<InputGroup
		class="chat-input h-10 border-0 bg-transparent outline-none"
		inputClass="px-3"
		aria-label="Chat message"
		autocapitalize="off"
		autocorrect="off"
		disabled={banned}
		maxlength={MAX_LENGTH}
		placeholder={banned
			? "You are banned from the channel"
			: `Message ${chat.channel.user.displayName}`}
		oninput={() => completer?.reset()}
		onkeydown={send}
		onmousedown={() => completer?.reset()}
		{...rest}
		bind:value={chat.value}
		bind:ref={
			() => input,
			(el) => {
				input = el;
				chat.input = el;
				completer = el ? new Completer(chat, el) : undefined;
			}
		}
	/>

	<div class="chat-toolbar flex items-center gap-2 ps-3 pe-1 pb-1">
		<Restrictions {chat} />

		<div class="ms-auto flex items-center gap-0.5">
			{#if chat.value.length}
				<span
					class={[
						"character-counter px-1 text-detail tabular-nums",
						chat.value.length === MAX_LENGTH ? "text-warning" : "text-fg-faint",
					]}
				>
					{chat.value.length} / {MAX_LENGTH}
				</span>
			{/if}

			{#if chat.channel.isMod}
				<DialogTrigger controller={dialogController(dialogs.poll(chat.channel.id))}>
					{#snippet render({ props })}
						<Button
							{...props}
							class={chatButton}
							size="icon"
							variant="ghost"
							aria-label="Create poll"
						>
							<IconPoll />
						</Button>
					{/snippet}
				</DialogTrigger>

				<DialogTrigger controller={dialogController(dialogs.prediction(chat.channel.id))}>
					{#snippet render({ props })}
						<Button
							{...props}
							class={chatButton}
							size="icon"
							variant="ghost"
							aria-label="Create prediction"
						>
							<IconPrediction />
						</Button>
					{/snippet}
				</DialogTrigger>
			{/if}

			<EmotePicker channel={chat.channel} />
		</div>
	</div>
</div>
