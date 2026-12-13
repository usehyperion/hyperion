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
- Do not write tests for functions or code that has `cccc` cognitive complexity less than or equal to 5, unless they contain regular expressions, using <https://github.com/moznion/cccc>
- Tests must run without auth or network. Fake Twitch, Tauri, and model objects with the minimum the code under test reads, cast with `as unknown as T` and an `oxlint-disable-next-line typescript/no-unsafe-type-assertion` comment.
- Mock with `vi.mock(import("..."))`. Automock when possible (e.g. `#lib/log.js`). Modules with import-time side effects need a factory, since automocking evaluates the original: `#lib/app.svelte.js`, `#lib/settings.js` (both touch the Tauri backend), and `#lib/shell/popout.js` (adds a window listener). Mock `@tauri-apps/plugin-os` whenever `#lib/util/index.js` is in the import graph.
- Tests run in Node with no DOM. A `window is not defined` error means a Tauri module was imported transitively: mock it rather than adding a DOM environment.
- Backend messages come from shared fixtures in `fixtures/irc/`: a raw IRC line and the JSON the backend parses it into. To cover a new message, add a fixture with `"parsed": null`, run `UPDATE_FIXTURES=1 cargo test` in `src-tauri`, review the generated JSON, and load it in frontend tests with `import.meta.glob` rather than hand-writing payloads.
- A passing run should print nothing to stderr. Run `vp test --reporter=verbose` to check.
- When you find a bug, it's tempting to jump straight into the code and fix it. A better approach is to write a failing test first that reproduces the bug, then fix the code and watch the test turn green. This has several benefits. The test proves the bug is real and not just a misunderstanding. It documents exactly what was broken. And it prevents the same bug from coming back later, because the test will catch it if someone accidentally reintroduces the same problem.
