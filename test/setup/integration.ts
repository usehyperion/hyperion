import { vi } from "vite-plus/test";

import { fakeLayout } from "#test/helpers/layout.ts";

vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.ts"));

vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

fakeLayout();
