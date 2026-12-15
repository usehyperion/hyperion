import type { PluginSetting } from "@usehyperion/plugin";

import type { SettingsCategory, SettingsField } from "#lib/components/settings/schema/types.ts";
import type { InstalledPlugin } from "#lib/plugins/internal.ts";
import { IconPlugins } from "#lib/icons.ts";
import { isPluginEnabled } from "#lib/plugins/host.svelte.ts";
import { plugins } from "#lib/plugins/internal.ts";
import { enabledKey, settingKey } from "#lib/plugins/settings.ts";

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
