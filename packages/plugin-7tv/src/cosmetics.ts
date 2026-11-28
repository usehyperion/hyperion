import type { EmoteData } from "@usehyperion/plugin";
import { SvelteMap } from "svelte/reactivity";

import type { PaintObject } from "./types";

export interface Paint {
	name: string;
	css: string;
}

/**
 * Paints and personal emotes, learned from live events.
 */
export class Cosmetics {
	/**
	 * Paints keyed by their id.
	 */
	public readonly paints = new Map<string, Paint>();

	/**
	 * The emotes of personal emote sets keyed by set id.
	 */
	public readonly personalSets = new SvelteMap<string, EmoteData[]>();

	/**
	 * The paint each user has equipped keyed by Twitch user id.
	 */
	public readonly userPaints = new SvelteMap<string, Paint | undefined>();

	/**
	 * The personal emote set each user has keyed by Twitch user id.
	 */
	public readonly userPersonalSets = new SvelteMap<string, string>();

	/**
	 * The emote with the given name in the user's personal emote set.
	 */
	public personalEmote(userId: string, name: string) {
		const setId = this.userPersonalSets.get(userId);

		return setId
			? this.personalSets.get(setId)?.find((emote) => emote.displayName === name)
			: undefined;
	}
}

function toRgb(decimal: number) {
	const r = (decimal >>> 24) & 255;
	const g = (decimal >>> 16) & 255;
	const b = (decimal >>> 8) & 255;
	const a = (decimal & 255) / 255;

	return `rgb(${r} ${g} ${b} / ${a.toFixed(2)})`;
}

/**
 * The CSS that paints text with the given paint.
 */
export function paintCss(paint: PaintObject) {
	const args: string[] = [];

	switch (paint.function) {
		case "LINEAR_GRADIENT": {
			args.push(`${paint.angle}deg`);
			break;
		}

		case "RADIAL_GRADIENT": {
			args.push(paint.shape);
			break;
		}

		case "URL": {
			args.push(paint.image_url);
			break;
		}
	}

	if (paint.function !== "URL") {
		for (const stop of paint.stops) {
			args.push(`${toRgb(stop.color)} ${stop.at * 100}%`);
		}
	}

	const cssFunction =
		(paint.repeat ? "repeating-" : "") + paint.function.toLowerCase().replace(/_/g, "-");

	const shadows = paint.shadows.map(
		(shadow) =>
			`drop-shadow(${shadow.x_offset}px ${shadow.y_offset}px ${shadow.radius}px ${toRgb(shadow.color)})`,
	);

	return [
		`background-color: currentcolor`,
		`background-image: ${cssFunction}(${args.join(", ")})`,
		`background-size: 100% 100%`,
		`background-clip: text`,
		`filter: ${shadows.join(" ")}`,
		`-webkit-text-fill-color: transparent`,
	].join(";");
}
