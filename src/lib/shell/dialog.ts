import type { DialogController } from "@ui-sdk/svelte/dialog";
import { createDialogController } from "@ui-sdk/svelte/dialog";

export const dialogs = {
	about: "about-dialog",
	join: "join-dialog",
	settings: "settings-dialog",
	plugin: (pluginId: string) => `plugin-dialog-${pluginId}`,
	poll: (channelId: string) => `poll-dialog-${channelId}`,
	prediction: (channelId: string) => `prediction-dialog-${channelId}`,
	pinDuration: (channelId: string) => `pin-duration-dialog-${channelId}`,
} as const;

const controllers = new Map<string, DialogController>();

export function dialogController(id: string) {
	return controllers.getOrInsertComputed(id, createDialogController);
}

export function openDialog(id: string) {
	return dialogController(id).open();
}

export function closeDialog(id: string) {
	return dialogController(id).close();
}
