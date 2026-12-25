<script lang="ts">
	import type { TokenInputValue, TokenInputValueChangeDetails } from "@ui-sdk/svelte/token-input";
	import type { KeyboardEventHandler } from "svelte/elements";
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";
	import {
		createTokenInputController,
		fromText,
		TokenInput,
		TokenInputEditor,
		TokenInputToken,
		toText,
	} from "@ui-sdk/svelte/token-input";

	import type { Chat } from "#lib/models/chat.svelte.ts";
	import type { ClassValue } from "#lib/util/styles.ts";
	import { Completer } from "#lib/chat/completer.ts";
	import { chatCodec, findEmote, plainText, typedToken } from "#lib/chat/tokens.ts";
	import EmotePicker from "#lib/components/emote-picker/EmotePicker.svelte";
	import EmoteLayers from "#lib/components/emote/EmoteLayers.svelte";
	import Suggestions from "#lib/components/Suggestions.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import { CommandError } from "#lib/errors/command-error.ts";
	import { IconPoll, IconPrediction, IconSend } from "#lib/icons.ts";
	import { settings } from "#lib/settings.ts";
	import { dialogController, dialogs } from "#lib/shell/dialog.ts";

	import Separator from "../ui/Separator.svelte";
	import ChatError from "./ChatError.svelte";
	import ChatReply from "./ChatReply.svelte";
	import Restrictions from "./Restrictions.svelte";

	const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta"]);
	const MAX_LENGTH = 500;

	interface Props {
		class?: ClassValue;
		chat: Chat;
	}

	const { class: className, chat }: Props = $props();

	const input = createTokenInputController();

	let anchor = $state<HTMLDivElement | null>(null);

	let historyIdx = $state(-1);
	let error = $state<string>("");
	let errorTimeout: ReturnType<typeof setTimeout> | undefined;
	let suggesting = $state(false);

	const codec = $derived(chatCodec(chat));
	const completer = $derived(new Completer(chat, input));
	const banned = $derived(chat.channel.banned);

	$effect(() => {
		chat.input = input;

		return () => {
			chat.input = null;
		};
	});

	function onValueChange(value: TokenInputValue, details: TokenInputValueChangeDetails) {
		const text = toText(value, codec);

		if (text.length > MAX_LENGTH && text.length > chat.value.length) {
			details.cancel();
			return;
		}

		chat.value = text;

		if (details.reason !== "imperative") {
			completer.reset();
		}

		// The value is still being committed here, so convert once it settles.
		if (details.inputType === "insertText") {
			queueMicrotask(convertTypedWord);
		}
	}

	function convertTypedWord() {
		const selection = input.editor.selection();

		if (!selection || selection.start !== selection.end) {
			return;
		}

		const typed = typedToken(chat, plainText(input.getValue()), selection.start);

		if (typed) {
			input.insert([typed.token, " "], { at: typed.range });
		}
	}

	function recall(message: string) {
		input.setValue(fromText(message, codec));
		input.focus({ at: "end" });
	}

	async function send(keep: boolean) {
		const message = chat.value.replaceAll("\n", " ").trim();

		if (!message) {
			return;
		}

		if (!keep) {
			input.clear();
		}

		historyIdx = -1;
		chat.history.push(message);

		try {
			await chat.send(message);
		} catch (err) {
			error = err instanceof CommandError ? err.message : "An unexpected error occurred.";

			clearTimeout(errorTimeout);
			errorTimeout = setTimeout(() => (error = ""), 5000);
		}
	}

	const onkeydown: KeyboardEventHandler<HTMLDivElement> = (event) => {
		if (event.defaultPrevented || event.isComposing) {
			return;
		}

		if (suggesting) {
			// ui-sdk ignores shift+tab so the cycling behavior needs to be done
			// manually; kinda gross but it works.
			if (event.key === "Tab") {
				event.preventDefault();

				event.currentTarget.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: event.shiftKey ? "ArrowUp" : "ArrowDown",
						bubbles: true,
						cancelable: true,
					}),
				);
			}

			return;
		}

		// With a modifier, the arrow keys move the cursor or switch splits.
		const modified = event.ctrlKey || event.metaKey || event.altKey;

		if (event.key === "Tab") {
			event.preventDefault();
			completer.tab(event.shiftKey);
		} else if (event.key === "Escape") {
			chat.replyTarget = null;
		} else if (event.key === "ArrowUp" && !modified) {
			event.preventDefault();

			if (!chat.history.length) {
				return;
			}

			if (historyIdx === -1) {
				historyIdx = chat.history.length - 1;
			} else if (historyIdx > 0) {
				historyIdx--;
			}

			recall(chat.history[historyIdx]);
		} else if (event.key === "ArrowDown" && !modified) {
			if (historyIdx === -1) {
				return;
			}

			event.preventDefault();

			if (historyIdx < chat.history.length - 1) {
				historyIdx++;
				recall(chat.history[historyIdx]);
			} else {
				historyIdx = -1;
				input.clear();
			}
		} else if (event.key === "Enter" && (event.shiftKey || event.ctrlKey)) {
			// Chat messages are a single line, and Ctrl+Enter sends without
			// clearing so the same message can be repeated.
			event.preventDefault();

			if (event.ctrlKey) {
				void send(true);
			}
		} else if (completer.suggestions.length && !MODIFIER_KEYS.has(event.key)) {
			completer.reset();
		}
	};
</script>

{#if chat.replyTarget}
	<ChatReply target={chat.replyTarget} oncancel={() => (chat.replyTarget = null)} />
{:else if error}
	<ChatError message={error} />
{/if}

<div
	class={[
		"chat-composer flex flex-col rounded-panel border border-line bg-surface-2 shadow-raised transition-[border-color,outline-color] duration-100",
		"hover:border-line-strong has-[.chat-input:focus-visible]:border-line-strong has-[.chat-input:focus-visible]:outline-[1.5px] has-[.chat-input:focus-visible]:-outline-offset-1 has-[.chat-input:focus-visible]:outline-focus",
		(chat.replyTarget || error) && "rounded-t-none",
		className,
	]}
	bind:this={anchor}
>
	<TokenInput
		controller={input}
		{codec}
		disabled={banned}
		defaultValue={fromText(chat.value, codec)}
		onSubmit={() => send(false)}
		{onValueChange}
	>
		{#snippet token(token)}
			{const emote = $derived(
				token.type === "emote" && settings.state["chat.emotes.inputPreviews"]
					? findEmote(chat, token.value)
					: undefined,
			)}

			{#if emote}
				<TokenInputToken
					class="inline-flex h-lh items-center rounded-sm align-top data-selected:bg-fg/20"
				>
					<EmoteLayers class="h-7 w-auto" {emote} layers={[]} size="display" />
				</TokenInputToken>
			{:else}
				<TokenInputToken
					class={[
						"rounded-sm data-selected:bg-fg/20",
						token.type === "mention" && "font-semibold",
					]}
					style={token.type === "mention"
						? chat.channel.viewers.getByLogin(token.value.toLowerCase())?.user.style
						: undefined}
				>
					{token.label}
				</TokenInputToken>
			{/if}
		{/snippet}

		<Suggestions
			{anchor}
			search={(trigger, query) => completer.suggest(trigger, query)}
			bind:open={suggesting}
		/>

		<TokenInputEditor
			class={[
				"chat-input max-h-32 min-h-10 overflow-y-auto px-3 py-2.5 text-body wrap-anywhere whitespace-pre-wrap outline-none selection:bg-fg/20",
				"data-disabled:cursor-not-allowed data-empty:before:pointer-events-none data-empty:before:text-fg-faint data-empty:before:content-[attr(aria-placeholder)]",
			]}
			aria-label="Chat message"
			autocapitalize="off"
			autocorrect="off"
			placeholder={banned
				? "You are banned from the channel"
				: `Message ${chat.channel.user.displayName}`}
			{onkeydown}
			onmousedown={() => completer.reset()}
		/>
	</TokenInput>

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
						<Button {...props} size="icon" variant="ghost" aria-label="Create poll">
							<IconPoll class="size-4" />
						</Button>
					{/snippet}
				</DialogTrigger>

				<DialogTrigger controller={dialogController(dialogs.prediction(chat.channel.id))}>
					{#snippet render({ props })}
						<Button
							{...props}
							size="icon"
							variant="ghost"
							aria-label="Create prediction"
						>
							<IconPrediction class="size-4" />
						</Button>
					{/snippet}
				</DialogTrigger>
			{/if}

			<EmotePicker channel={chat.channel} />

			{#if settings.state["chat.sendButton"]}
				<Button
					size="icon"
					variant="ghost"
					aria-label="Send message"
					disabled={banned || !chat.value.trim()}
					onclick={() => {
						void send(false);
						input.focus();
					}}
				>
					<IconSend class="size-4" />
				</Button>
			{/if}
		</div>
	</div>
</div>
