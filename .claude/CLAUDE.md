<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at <https://viteplus.dev/guide/>.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

## Writing Tests

- Only write tests that would catch a real regression: behavior a user would notice breaking, edge cases, and races. Don't test trivial logic or restate what the code obviously does. Check `git log --grep "^fix"` for areas that have broken before.
- Tests must run without auth or network. Fake Twitch, Tauri, and model objects with the minimum the code under test reads, cast with `as unknown as T` and an `oxlint-disable-next-line typescript/no-unsafe-type-assertion` comment.
- Mock with `vi.mock(import("..."))`. Automock when possible (e.g. `#lib/log.js`). Modules with import-time side effects need a factory, since automocking evaluates the original: `#lib/app.svelte.js`, `#lib/settings.js` (both touch the Tauri backend), and `#lib/shell/popout.js` (adds a window listener). Mock `@tauri-apps/plugin-os` whenever `#lib/util/index.js` is in the import graph.
- Tests run in Node with no DOM. A `window is not defined` error means a Tauri module was imported transitively: mock it rather than adding a DOM environment. Code that is about the DOM itself (e.g. `#lib/shell/mode.svelte.js`) opts in per file with `// @vitest-environment happy-dom`.
- Backend messages come from shared fixtures in `fixtures/irc/`: a raw IRC line and the JSON the backend parses it into. To cover a new message, add a fixture with `"parsed": null`, run `UPDATE_FIXTURES=1 cargo test` in `src-tauri`, review the generated JSON, and load it in frontend tests with `import.meta.glob` rather than hand-writing payloads.
- Unit tests sit next to their module in `src/`. Flows across modules (e.g. an IRC line ending up rendered in chat) go in `test/integration/`, which runs in happy-dom with the real app and fakes only Tauri (`test/setup/integration.ts`). Render with `render` and `settle` from `#test/helpers/render.ts`; virtua gets a fake layout from `#test/helpers/layout.ts`.
- Mocks shared by several files live in `test/mocks/` and are loaded with `vi.mock(import("..."), () => import("#test/mocks/..."))`.
- Benchmarks are `*.bench.ts` files run with `vp run bench`, which uses production Svelte; plain `vp test bench` measures dev-mode overhead instead.
- A passing run should print nothing to stderr. Run `vp test --reporter=verbose` to check.
- When you find a bug, first write a failing test that reproduces it, then fix the code and watch the test pass. The test proves the bug is real and keeps it from coming back.
