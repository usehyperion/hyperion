import type { settings as real } from "#lib/settings.ts";

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
export const settings = { state: {} } as unknown as typeof real;
