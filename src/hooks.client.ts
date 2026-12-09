import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import localizedFormat from "dayjs/plugin/localizedFormat";
import relativeTime from "dayjs/plugin/relativeTime";

import { log } from "#lib/log.js";
import { startPlugins } from "#lib/plugins/host.svelte.js";
import { settings } from "#lib/settings.js";
import { loadThemes } from "#lib/shell/themes.js";

dayjs.extend(duration);
dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);

export async function init() {
	// Settings need to be started before plugins so their settings are loaded
	// before they're read.
	await settings.start().catch(log.swallow("Failed to load settings"));

	startPlugins();

	// Themes are optional, so errors shouldn't block the app from starting
	await loadThemes().catch(log.swallow("Failed to load themes"));
}
