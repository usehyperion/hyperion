<script lang="ts">
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";

	import type { PluginField } from "#lib/components/settings/schema/types.js";

	import Button from "#lib/components/ui/Button.svelte";
	import Switch from "#lib/components/ui/Switch.svelte";
	import { IconDisclosure, IconPlugins, IconSettings } from "#lib/icons.js";
	import { settings } from "#lib/settings.js";
	import { dialogController, dialogs } from "#lib/shell/dialog.js";
	import { parseMarkdown } from "#lib/util/index.js";

	import PluginDialog from "./PluginDialog.svelte";

	interface Props {
		field: PluginField;
	}

	const { field }: Props = $props();

	const uid = $props.id();

	const manifest = $derived(field.plugin.manifest);
	const enabled = $derived(settings.state[field.id] !== false);
	const count = $derived(field.fields.length);
</script>

<article class="rounded-panel border border-line bg-surface-0" aria-labelledby="{uid}-name">
	<div class="flex items-start gap-3 p-3">
		<div
			class={[
				"flex size-8 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 transition-colors",
				enabled ? "text-fg" : "text-fg-faint",
			]}
		>
			<IconPlugins class="size-4" aria-hidden="true" />
		</div>

		<div class="flex min-w-0 flex-1 flex-col gap-0.5">
			<div class="flex items-baseline gap-1.5">
				<h3 class="truncate text-body leading-5 font-medium" id="{uid}-name">
					{manifest.name}
				</h3>

				<span class="shrink-0 text-caption text-fg-faint tabular-nums">
					v{manifest.version}
				</span>
			</div>

			<p class="text-caption/relaxed text-fg-muted">
				{@html parseMarkdown(manifest.description)}
			</p>
		</div>

		<Switch
			class="mt-0.5"
			aria-label="Enable {manifest.name}"
			bind:checked={settings.state[field.id]}
		/>
	</div>

	{#if count > 0}
		<div class="border-t border-line p-1">
			<DialogTrigger controller={dialogController(dialogs.plugin(manifest.id))}>
				{#snippet render({ props })}
					<Button {...props} class="w-full justify-start" size="sm" variant="ghost">
						<IconSettings />
						Settings

						<span class="ms-auto text-fg-faint tabular-nums">{count}</span>

						<IconDisclosure />
					</Button>
				{/snippet}
			</DialogTrigger>
		</div>

		<PluginDialog {field} />
	{/if}
</article>
