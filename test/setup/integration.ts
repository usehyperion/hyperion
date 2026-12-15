import { vi } from "vite-plus/test";

import { fakeLayout } from "#test/helpers/layout.ts";

// @ts-expect-error
vi.mock(import("@tauri-store/svelte"), () => import("#test/mocks/tauri-store.svelte.ts"));
vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.ts"));

fakeLayout();
