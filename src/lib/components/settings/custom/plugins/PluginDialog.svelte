<script lang="ts">
	import { DialogClose, DialogDescription, DialogTitle } from "@ui-sdk/svelte/dialog";

	import type { PluginField } from "#lib/components/settings/schema/types.js";

	import FieldControl from "#lib/components/settings/FieldControl.svelte";
	import Button from "#lib/components/ui/Button.svelte";
	import Dialog from "#lib/components/ui/Dialog.svelte";
	import Field from "#lib/components/ui/Field.svelte";
	import Switch from "#lib/components/ui/Switch.svelte";
	import { settings } from "#lib/settings.js";
	import { dialogs } from "#lib/shell/dialog.js";
	import { parseMarkdown } from "#lib/util/index.js";

	interface Props {
		field: PluginField;
	}

	const { field }: Props = $props();

	const manifest = $derived(field.plugin.manifest);
	const enabled = $derived(settings.state[field.id] !== false);
</script>

<Dialog id={dialogs.plugin(manifest.id)} class="max-w-lg">
	{#snippet header()}
		<div class="flex items-baseline gap-1.5">
			<DialogTitle class="text-body font-semibold">{manifest.name}</DialogTitle>

			<span class="text-caption text-fg-faint tabular-nums">v{manifest.version}</span>
		</div>

		<DialogDescription class="text-detail text-fg-muted">
			{@html parseMarkdown(manifest.description)}
		</DialogDescription>
	{/snippet}

	{#if !enabled}
		<p
			class="rounded-control border border-line bg-surface-2 px-2.5 py-2 text-caption text-fg-muted"
		>
			Turn on {manifest.name} to change its settings.
		</p>
	{/if}

	<div class="space-y-5 divide-y divide-line *:not-last:pb-5">
		{#each field.fields as subField (subField)}
			<FieldControl field={subField} />
		{/each}
	</div>

	{#snippet footer()}
		<Field class="mr-auto" layout="choice" label="Enabled">
			<Switch bind:checked={settings.state[field.id]} />
		</Field>

		<DialogClose>
			{#snippet render({ props })}
				<Button {...props} size="sm" variant="secondary">Done</Button>
			{/snippet}
		</DialogClose>
	{/snippet}
</Dialog>
