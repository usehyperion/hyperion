import type { PluginDefinition, PluginManifest } from "@usehyperion/plugin";
import bttv from "@usehyperion/plugin-bttv";
import bttvPackage from "@usehyperion/plugin-bttv/package.json";
import ffz from "@usehyperion/plugin-ffz";
import ffzPackage from "@usehyperion/plugin-ffz/package.json";

export interface InstalledPlugin {
	readonly manifest: PluginManifest;
	readonly definition: PluginDefinition;
}

interface PluginPackage {
	version: string;
	hyperion: Omit<PluginManifest, "version">;
}

const ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The setting every plugin has for turning it on and off.
 */
const RESERVED_SETTINGS = new Set(["enabled"]);

function bundled(pkg: PluginPackage, definition: PluginDefinition): InstalledPlugin {
	const manifest = { ...pkg.hyperion, version: pkg.version };

	if (!ID_REGEX.test(manifest.id)) {
		throw new Error(`Plugin id "${manifest.id}" must be lowercase letters, digits, and dashes`);
	}

	for (const key of Object.keys(definition.settings ?? {})) {
		if (RESERVED_SETTINGS.has(key)) {
			throw new Error(`Plugin "${manifest.id}" uses the reserved setting "${key}"`);
		}
	}

	return { manifest, definition };
}

export const plugins: readonly InstalledPlugin[] = [
	bundled(bttvPackage, bttv),
	bundled(ffzPackage, ffz),
].toSorted((a, b) => a.manifest.name.localeCompare(b.manifest.name));

const ids = new Set<string>();

for (const { manifest } of plugins) {
	if (ids.has(manifest.id)) {
		throw new Error(`Duplicate plugin id "${manifest.id}"`);
	}

	ids.add(manifest.id);
}
