import { MediaQuery } from "svelte/reactivity";

// Also read by the FOUC script in app.html
const STORAGE_KEY = "hyperion:color-scheme";

const MODES = ["light", "dark", "system"] as const;

export type Mode = (typeof MODES)[number];

export function isMode(value: unknown): value is Mode {
	return MODES.some((mode) => mode === value);
}

class ModeState {
	readonly #systemDark = new MediaQuery("(prefers-color-scheme: dark)");
	#preference = $state<Mode>(readStored());

	/**
	 * The mode the user picked, persisted across launches.
	 */
	public get preference() {
		return this.#preference;
	}

	public set preference(value: Mode) {
		this.#preference = value;
		localStorage.setItem(STORAGE_KEY, value);
	}

	/**
	 * Whether dark mode is in effect, following the OS when the preference is `system`.
	 */
	public get dark() {
		return (
			this.#preference === "dark" ||
			(this.#preference === "system" && this.#systemDark.current)
		);
	}
}

function readStored() {
	try {
		const value = localStorage.getItem(STORAGE_KEY);
		return isMode(value) ? value : "system";
	} catch {
		return "system";
	}
}

export const mode = new ModeState();

/**
 * Applies the current mode to the document. Reads {@linkcode mode}, so an effect calling it re-runs
 * when the preference or the OS setting changes.
 */
export function applyMode() {
	const dark = mode.dark;
	const root = document.documentElement;

	// Prevent transitions from running while the colors are changing.
	const style = document.createElement("style");
	style.textContent = "*, *::before, *::after { transition: none !important; }";

	document.head.append(style);

	root.classList.toggle("dark", dark);
	root.style.colorScheme = dark ? "dark" : "light";

	// Force a style recalc while transitions are still off, otherwise they come
	// back before the new colors are computed.
	root.getBoundingClientRect();
	style.remove();
}
