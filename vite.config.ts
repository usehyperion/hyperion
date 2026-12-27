import { oxfmt } from "@olivermrose/config/oxfmt";
import { oxlint } from "@olivermrose/config/oxlint";
import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { FileSystemIconLoader } from "unplugin-icons/loaders";
import icons from "unplugin-icons/vite";
import devtoolsJson from "vite-plugin-devtools-json";
import { defineConfig } from "vite-plus";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
	build: {
		target: "esnext",
		rolldownOptions: {
			experimental: {
				lazyBarrel: true,
			},
		},
	},
	clearScreen: false,
	// Tests otherwise get Svelte's server build, where effects never run.
	resolve: process.env.VITEST ? { conditions: ["browser"] } : undefined,
	plugins: [
		devtoolsJson(),
		tailwindcss(),
		sveltekit({
			adapter: adapter({ fallback: "index.html" }),
		}),
		icons({
			compiler: "svelte",
			customCollections: {
				local: FileSystemIconLoader("./src/assets/icons"),
				logos: FileSystemIconLoader("./src/assets/logos"),
			},
			iconCustomizer(collection, _icon, props) {
				if (collection === "hugeicons") {
					props.width = "1em";
					props.height = "1em";
				}
			},
		}),
	],
	server: {
		hmr: host
			? {
					host,
					port: 1421,
					protocol: "ws",
				}
			: undefined,
		host: host || false,
		port: 1420,
		strictPort: true,
		watch: {
			ignored: ["**/src-tauri/**"],
		},
	},
	staged: {
		"*.{ts,svelte,json}": "vp check --fix",
	},
	test: {
		restoreMocks: true,
		projects: [
			{
				extends: true,
				test: {
					name: "unit",
					pool: "threads",
					include: ["src/**/*.test.ts"],
				},
			},
			{
				extends: true,
				test: {
					name: "integration",
					pool: "threads",
					include: ["test/integration/**/*.test.ts"],
					environment: "happy-dom",
					setupFiles: ["test/setup/integration.ts"],
				},
			},
		],
	},
	fmt: oxfmt(
		{ svelte: true },
		{
			sortTailwindcss: {
				stylesheet: "./src/styles/app.css",
			},
			ignorePatterns: [".claude/**", "src/assets/**", "src-tauri/icons/*.icon/**"],
		},
	),
	lint: oxlint(
		{ perfectionist: true },
		{
			options: {
				typeAware: true,
			},
			rules: {
				"@stylistic/no-mixed-spaces-and-tabs": ["error", "smart-tabs"],
				"no-shadow": "allow",
				"no-underscore-dangle": ["error", { allow: ["__typename"] }],
				"import/no-unassigned-import": "allow",
				"typescript/consistent-return": "allow",
				"typescript/no-floating-promises": "allow",
				"unicorn/filename-case": [
					"error",
					{
						cases: {
							kebabCase: true,
						},
					},
				],
				"unicorn/no-null": "allow",
				"unicorn/number-literal-case": "error",
			},
			overrides: [
				{
					files: ["src/**"],
					rules: {
						"no-restricted-imports": [
							"error",
							{
								patterns: [
									{
										group: ["../*"],
										message: "Import from #lib/ instead.",
									},
								],
							},
						],
					},
				},
				{
					files: ["*.svelte"],
					rules: {
						"import/no-self-import": "allow",
						"unicorn/filename-case": [
							"error",
							{
								cases: {
									pascalCase: true,
								},
							},
						],
					},
				},
			],
		},
	),
});
