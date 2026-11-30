import type { PluginSetting } from "@usehyperion/plugin";

import type { InstalledPlugin } from "#lib/plugins/internal.js";

import { IconPlugins } from "#lib/icons.js";
import { isPluginEnabled } from "#lib/plugins/host.svelte.js";
import { plugins } from "#lib/plugins/internal.js";
import { enabledKey, settingKey } from "#lib/plugins/settings.js";

import type { SettingsCategory, SettingsField } from "../types";

function toField(plugin: InstalledPlugin, key: string, setting: PluginSetting): SettingsField {
	const base = {
		id: settingKey(plugin.manifest.id, key),
		label: setting.label,
		description: setting.description,
		keywords: setting.keywords,
		disabled: () => !isPluginEnabled(plugin),
	};

	switch (setting.type) {
		case "switch":
			return {
				...base,
				type: "switch",
			};
		case "input":
			return {
				...base,
				type: "input",
				placeholder: setting.placeholder,
			};
		case "radio":
		case "select":
			return {
				...base,
				type: setting.type,
				items: setting.items,
			};
	}

	return {
		...base,
		type: "slider",
		min: setting.min,
		max: setting.max,
		step: setting.step,
		showSteps: setting.showSteps,
		formatValue: setting.formatValue,
	};
}

export default {
	order: 50,
	label: "Plugins",
	icon: IconPlugins,
	fields: plugins.map((plugin) => ({
		type: "group",
		label: plugin.manifest.name,
		fields: [
			{
				id: enabledKey(plugin.manifest.id),
				type: "switch",
				label: `Enable ${plugin.manifest.name}`,
				description: plugin.manifest.description,
				keywords: ["plugin", plugin.manifest.id],
			},
			...Object.entries(plugin.settings).map(([key, setting]) =>
				toField(plugin, key, setting),
			),
		],
	})),
} satisfies SettingsCategory;
