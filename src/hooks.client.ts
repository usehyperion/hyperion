import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import localizedFormat from "dayjs/plugin/localizedFormat";
import relativeTime from "dayjs/plugin/relativeTime";

import { app } from "#lib/app.svelte.ts";
import { log } from "#lib/log.ts";
import { startPlugins } from "#lib/plugins/host.svelte.ts";
import { settings } from "#lib/settings.ts";
import { storage } from "#lib/shell/stores.ts";
import { loadThemes } from "#lib/shell/themes.ts";

dayjs.extend(duration);
dayjs.extend(localizedFormat);
dayjs.extend(relativeTime);

export async function init() {
	// Plugins read their settings when they start, and the root load reads the
	// signed in user from the storage.
	await Promise.all([
		settings.start().catch(log.swallow("Failed to load settings")),
		storage.start().catch(log.swallow("Failed to load storage")),
	]);

	app.splits.load(storage.state.layout);
	startPlugins();

	// Themes are optional, so errors shouldn't block the app from starting
	await loadThemes().catch(log.swallow("Failed to load themes"));
}
