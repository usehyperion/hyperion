<script lang="ts">
	import type { Pin } from "#lib/models/pin.svelte.ts";
	import Message from "#lib/components/message/Message.svelte";
	import Username from "#lib/components/user/Username.svelte";
	import { IconPin, IconPinDuration, IconUnpin } from "#lib/icons.ts";
	import { dialogController, dialogs } from "#lib/shell/dialog.ts";
	import { everySecond } from "#lib/util/clock.ts";
	import { clamp } from "#lib/util/math.ts";
	import { formatDuration } from "#lib/util/time.ts";

	import NoticeAction, { details, hide } from "./NoticeAction.svelte";
	import PinDurationDialog from "./PinDurationDialog.svelte";

	interface Props {
		pin: Pin;
	}

	const { pin }: Props = $props();

	let expanded = $state(true);

	const remaining = $derived(Math.max(0, (pin.expirationTimestamp ?? 0) - everySecond.now));
	const fraction = $derived(pin.duration ? clamp(0, remaining / (pin.duration * 1000), 1) : 0);
</script>

<div class="pin relative px-3 py-2 text-body">
	<div
		class={["pin-header flex items-center gap-1 text-detail text-fg-muted", expanded && "mb-1"]}
	>
		<IconPin class="size-3" />

		<span>Pinned by <Username user={pin.pinner} /></span>

		<div class="-me-1 ml-auto flex items-center gap-0.5">
			{#if pin.message.channel.isMod}
				<NoticeAction
					icon={IconPinDuration}
					tooltip="Change duration"
					dialog={dialogController(dialogs.pinDuration(pin.message.channel.id))}
				/>

				<NoticeAction icon={IconUnpin} tooltip="Unpin" onclick={() => pin.unpin()} />
			{/if}

			{@render details(expanded, () => (expanded = !expanded))}
			{@render hide(() => pin.hide())}
		</div>
	</div>

	{#if expanded}
		<Message message={pin.message} nested />
	{/if}

	{#if pin.duration !== null}
		<div
			class="pin-timer absolute inset-x-0 bottom-0 h-0.5 bg-surface-2"
			role="timer"
			aria-label="{formatDuration(Math.ceil(remaining / 1000))} remaining"
		>
			<div
				class="pin-timer-progress h-full bg-fg transition-[width] duration-1000 ease-linear"
				style:width="{fraction * 100}%"
			></div>
		</div>
	{/if}
</div>

<PinDurationDialog {pin} />
