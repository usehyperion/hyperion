import type { PluginSetting } from "@usehyperion/plugin";

import type { InstalledPlugin } from "#lib/plugins/internal.js";

import { IconPlugins } from "#lib/icons.js";
import { isPluginEnabled } from "#lib/plugins/host.svelte.js";
import { plugins } from "#lib/plugins/internal.js";
import { enabledKey, settingKey } from "#lib/plugins/settings.js";

import type { SettingsCategory, SettingsField } from "../types";

function toField(plugin: InstalledPlugin, key: string, setting: PluginSetting): SettingsField {
	return {
		...setting,
		id: settingKey(plugin.manifest.id, key),
		disabled: () => !isPluginEnabled(plugin),
	};
}

export default {
	order: 50,
	label: "Plugins",
	icon: IconPlugins,
	fields: [
		{
			type: "group",
			fields: plugins.map((plugin) => ({
				id: enabledKey(plugin.manifest.id),
				type: "plugin",
				label: plugin.manifest.name,
				description: plugin.manifest.description,
				keywords: ["plugin", plugin.manifest.id],
				plugin,
				fields: Object.entries(plugin.settings).map(([key, setting]) =>
					toField(plugin, key, setting),
				),
			})),
		},
	],
} satisfies SettingsCategory;
