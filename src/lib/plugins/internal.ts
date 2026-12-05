import type {
	PluginConstructor,
	PluginManifest,
	PluginModule,
	PluginSettings,
} from "@usehyperion/plugin";
import * as seventv from "@usehyperion/plugin-7tv";
import seventvPackage from "@usehyperion/plugin-7tv/package.json";
import * as bttv from "@usehyperion/plugin-bttv";
import bttvPackage from "@usehyperion/plugin-bttv/package.json";
import * as ffz from "@usehyperion/plugin-ffz";
import ffzPackage from "@usehyperion/plugin-ffz/package.json";

export interface InstalledPlugin {
	readonly manifest: PluginManifest;
	readonly main: PluginConstructor;
	readonly settings: PluginSettings;
}

interface PluginPackage {
	version: string;
	hyperion: Omit<PluginManifest, "version">;
}

const ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_SETTINGS = new Set(["enabled"]);
const RESERVED_IDS = new Set(["twitch"]);

function bundled(pkg: PluginPackage, module: PluginModule): InstalledPlugin {
	const manifest = {
		...pkg.hyperion,
		version: pkg.version,
	};

	if (!ID_REGEX.test(manifest.id)) {
		throw new Error(`Plugin id "${manifest.id}" must be lowercase letters, digits, and dashes`);
	}

	if (RESERVED_IDS.has(manifest.id)) {
		throw new Error(`Plugin id "${manifest.id}" is reserved`);
	}

	const settings = module.default.settings ?? {};

	for (const key of Object.keys(settings)) {
		if (RESERVED_SETTINGS.has(key)) {
			throw new Error(`Plugin "${manifest.id}" uses the reserved setting "${key}"`);
		}
	}

	return {
		manifest,
		settings,
		main: module.default,
	};
}

export const plugins: readonly InstalledPlugin[] = [
	bundled(seventvPackage, seventv),
	bundled(bttvPackage, bttv),
	bundled(ffzPackage, ffz),
];

const ids = new Set<string>();

for (const { manifest } of plugins) {
	if (ids.has(manifest.id)) {
		throw new Error(`Duplicate plugin id "${manifest.id}"`);
	}

	ids.add(manifest.id);
}
