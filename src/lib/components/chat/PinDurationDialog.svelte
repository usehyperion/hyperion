<script lang="ts">
	import type { Pin } from "#lib/models/pin.svelte.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import Dialog from "#lib/components/ui/Dialog.svelte";
	import Field from "#lib/components/ui/Field.svelte";
	import * as RadioGroup from "#lib/components/ui/radio-group/index.ts";
	import Slider from "#lib/components/ui/Slider.svelte";
	import { closeDialog, dialogs } from "#lib/shell/dialog.ts";
	import { clamp } from "#lib/util/math.ts";
	import { formatDuration } from "#lib/util/time.ts";

	const MIN_DURATION = 30;
	const MAX_DURATION = 30 * 60;

	interface Props {
		pin: Pin;
	}

	const { pin }: Props = $props();

	let error = $state<string | null>(null);

	let mode = $derived(pin.duration === null ? "stream" : "duration");
	let duration = $derived(clamp(MIN_DURATION, pin.duration ?? 1200, MAX_DURATION));

	const dialogId = $derived(dialogs.pinDuration(pin.message.channel.id));

	async function save() {
		error = null;

		try {
			await pin.update(mode === "stream" ? null : duration);
		} catch (err) {
			error = err instanceof Error ? err.message : "An unknown error occurred.";
			return;
		}

		closeDialog(dialogId);
	}
</script>

<Dialog
	id={dialogId}
	title="Pin duration"
	description="Choose how long this message stays pinned"
	onOpenChange={(open) => {
		if (!open) error = null;
	}}
>
	<RadioGroup.Root class="gap-2.5" aria-label="Pin duration" bind:value={mode}>
		<Field layout="choice" label="For a set duration">
			<RadioGroup.Item value="duration" />
		</Field>

		<Slider
			class="ps-6"
			label="Duration"
			min={MIN_DURATION}
			max={MAX_DURATION}
			step={[MIN_DURATION, 60, 120, 180, 300, 600, 900, 1200, MAX_DURATION]}
			disabled={mode !== "duration"}
			formatValue={formatDuration}
			bind:value={duration}
		/>

		<Field layout="choice" label="Until the stream ends">
			<RadioGroup.Item value="stream" />
		</Field>
	</RadioGroup.Root>

	{#if error}
		<p class="text-detail text-danger">{error}</p>
	{/if}

	{#snippet footer()}
		<Button size="sm" onclick={save}>Save</Button>
	{/snippet}
</Dialog>
