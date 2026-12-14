import type { Colord } from "colord";
import { colord, extend } from "colord";
import a11yPlugin from "colord/plugins/a11y";
import oklchPlugin from "colord/plugins/oklch";
import { createSubscriber } from "svelte/reactivity";

extend([a11yPlugin, oklchPlugin]);

interface Background {
	css: string;
	color: Colord;
}

const colorCache = new Map<string, string>();

let background: Background | null = null;
let observing = false;

const subscribeBackground = createSubscriber((update) => {
	observing = true;

	const observer = new MutationObserver(() => {
		background = null;
		update();
	});

	observer.observe(document.documentElement, {
		attributeFilter: ["class", "style"],
	});

	return () => {
		observing = false;
		background = null;
		observer.disconnect();
	};
});

function currentBackground() {
	if (background) {
		return background;
	}

	const css = getComputedStyle(document.body).backgroundColor;
	const value = { css, color: colord(css) };

	// Nothing clears it when the theme changes unless it's being observed.
	if (observing) {
		background = value;
	}

	return value;
}

export function makeReadable(foreground: string) {
	if (foreground === "inherit") {
		return foreground;
	}

	subscribeBackground();

	const { css, color: bg } = currentBackground();
	const key = `${foreground}:${css}`;

	const seen = colorCache.get(key);

	if (seen) {
		return seen;
	}

	let fg = colord(foreground);
	let contrast = fg.contrast(bg);

	if (contrast >= 4.5) {
		colorCache.set(key, fg.toHex());
		return fg.toHex();
	}

	const lighten = bg.luminance() < 0.5;
	let i = 0;

	while (contrast < 4.5 && i < 50) {
		fg = lighten ? fg.lighten(0.1) : fg.darken(0.1);
		contrast = fg.contrast(bg);
		i++;
	}

	const adjusted = fg.toHex();
	colorCache.set(key, adjusted);

	return adjusted;
}
