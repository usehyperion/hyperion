import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { svelte } from "@sveltejs/vite-plugin-svelte";
import type { Plugin, PluginOption } from "vite";

import type { BuiltManifest } from "./index";

export interface HyperionOptions {
	/**
	 * The path of the module that default exports the plugin definition,
	 * relative to the Vite root. The default is `src/index.ts`.
	 */
	entry?: string;
}

interface PackageJson {
	version?: string;
	hyperion?: Record<string, unknown>;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
}

const API_PACKAGE = "@usehyperion/plugin";
const ENTRY_FILE = "index.js";
const ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Modules that the build leaves as imports because the app supplies them at
 * runtime. Svelte must come from the app, because reactivity and context only
 * work inside one copy of the Svelte runtime.
 */
const SHARED = /^svelte(?:\/|$)/;

/**
 * Returns the Vite plugins that build a Hyperion plugin in library mode.
 *
 * The build reads the manifest from the `hyperion` field in package.json and
 * fails if a field is missing or the id is not valid. Svelte imports stay
 * external, and component styles are inlined into the JavaScript.
 */
export function hyperion(options: HyperionOptions = {}): PluginOption[] {
	let root = process.cwd();
	let manifest: BuiltManifest;

	const plugin: Plugin = {
		name: "hyperion:plugin",
		config(config) {
			root = resolve(config.root ?? process.cwd());

			return {
				build: {
					target: "esnext",
					minify: true,
					lib: {
						entry: resolve(root, options.entry ?? "src/index.ts"),
						formats: ["es"],
						fileName: () => ENTRY_FILE,
					},
					rolldownOptions: {
						external: (id) => SHARED.test(id),
					},
				},
			};
		},
		buildStart() {
			manifest = readManifest(root, (message) => this.error(message));
		},
		generateBundle() {
			this.emitFile({
				type: "asset",
				fileName: "manifest.json",
				source: `${JSON.stringify(manifest, null, "\t")}\n`,
			});
		},
	};

	return [
		// Each component injects its own styles, so the build emits no CSS file
		// and the plugin stays one module.
		svelte({
			emitCss: false,
			compilerOptions: { css: "injected" },
		}),
		plugin,
	];
}

function readManifest(root: string, fail: (message: string) => never): BuiltManifest {
	const pkgPath = resolve(root, "package.json");
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as PackageJson;
	const meta = pkg.hyperion ?? fail(`${pkgPath} has no "hyperion" field`);

	function field(key: string) {
		const value = meta[key];

		return typeof value === "string" && value.trim()
			? value.trim()
			: fail(`"hyperion.${key}" in ${pkgPath} must be a non-empty string`);
	}

	const id = field("id");

	if (!ID_REGEX.test(id)) {
		fail(`"hyperion.id" must be lowercase letters, digits, and dashes, got "${id}"`);
	}

	const range =
		pkg.peerDependencies?.[API_PACKAGE] ??
		pkg.dependencies?.[API_PACKAGE] ??
		pkg.devDependencies?.[API_PACKAGE] ??
		fail(`${pkgPath} must depend on ${API_PACKAGE}`);

	const require = createRequire(pkgPath);
	const installed = (name: string) =>
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		(require(`${name}/package.json`) as { version: string }).version;

	return {
		id,
		name: field("name"),
		description: field("description"),
		version: pkg.version ?? fail(`${pkgPath} has no "version"`),
		api: resolveRange(range, () => installed(API_PACKAGE)),
		svelte: installed("svelte"),
		entry: ENTRY_FILE,
	};
}

function resolveRange(range: string, version: () => string) {
	if (!range.startsWith("workspace:")) {
		return range;
	}

	const spec = range.slice("workspace:".length);

	switch (spec) {
		case "*":
			return version();
		case "^":
		case "~":
			return spec + version();
		default:
			return spec;
	}
}
