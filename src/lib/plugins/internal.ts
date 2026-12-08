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

// "twitch" would collide with the app's own badge set.
const RESERVED_ID = "twitch";
const RESERVED_SETTING = "enabled";

const ids = new Set<string>();

function bundled(pkg: PluginPackage, module: PluginModule): InstalledPlugin {
	const manifest = { ...pkg.hyperion, version: pkg.version };
	const settings = module.default.settings ?? {};

	if (!ID_REGEX.test(manifest.id)) {
		throw new Error(`Plugin id "${manifest.id}" must be lowercase letters, digits, and dashes`);
	}

	if (manifest.id === RESERVED_ID || ids.has(manifest.id)) {
		throw new Error(`Plugin id "${manifest.id}" is reserved or already used`);
	}

	if (Object.hasOwn(settings, RESERVED_SETTING)) {
		throw new Error(`Plugin "${manifest.id}" uses the reserved setting "${RESERVED_SETTING}"`);
	}

	ids.add(manifest.id);

	return { manifest, settings, main: module.default };
}

export const plugins: readonly InstalledPlugin[] = [
	bundled(seventvPackage, seventv),
	bundled(bttvPackage, bttv),
	bundled(ffzPackage, ffz),
];
