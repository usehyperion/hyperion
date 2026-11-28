import type { InstalledPlugin } from "./internal";

export type PluginSettingKey = `plugins.${string}`;

export function settingKey(pluginId: string, key: string): PluginSettingKey {
	return `plugins.${pluginId}.${key}`;
}

export function enabledKey(pluginId: string) {
	return settingKey(pluginId, "enabled");
}

/**
 * The default value of every setting of the given plugins, including whether
 * each plugin is enabled.
 */
export function pluginDefaults(plugins: readonly InstalledPlugin[]) {
	const defaults: Record<PluginSettingKey, unknown> = {};

	for (const { manifest, definition } of plugins) {
		defaults[enabledKey(manifest.id)] = true;

		for (const [key, setting] of Object.entries(definition.settings ?? {})) {
			defaults[settingKey(manifest.id, key)] = setting.default;
		}
	}

	return defaults;
}
