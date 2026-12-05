# `@usehyperion/plugin`

```ts
import { hyperion } from "@usehyperion/plugin/vite";
// vite.config.ts
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [hyperion()],
});
```

The output is an ES module and a `manifest.json` that the app installs.
