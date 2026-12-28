<script lang="ts">
	import { appLogDir } from "@tauri-apps/api/path";
	import { openPath } from "@tauri-apps/plugin-opener";
	import { DialogTrigger } from "@ui-sdk/svelte/dialog";

	import { app } from "#lib/app.svelte.ts";
	import Button from "#lib/components/ui/Button.svelte";
	import { IconAbout, IconLogOut, IconOpenFolder } from "#lib/icons.ts";
	import { closeDialog, dialogController, dialogs } from "#lib/shell/dialog.ts";

	import AboutDialog from "./AboutDialog.svelte";

	async function openLogDir() {
		await openPath(await appLogDir());
	}
</script>

<!-- Lines the labels up with the category tabs above, which have larger icons and a border. -->
<div class="space-y-1 *:w-full *:justify-start *:gap-2.25">
	<Button variant="ghost" onclick={openLogDir}>
		<IconOpenFolder />
		Open logs
	</Button>

	<DialogTrigger controller={dialogController(dialogs.about)}>
		{#snippet render({ props })}
			<Button {...props} variant="ghost">
				<IconAbout />
				About
			</Button>
		{/snippet}
	</DialogTrigger>

	{#if app.user}
		<Button
			variant="ghost"
			onclick={async () => {
				closeDialog(dialogs.settings);
				await app.logOut();
			}}
		>
			<IconLogOut />
			Log out
		</Button>
	{/if}
</div>

<AboutDialog />
