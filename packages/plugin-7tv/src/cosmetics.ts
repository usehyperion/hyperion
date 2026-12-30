import type { BadgeData, EmoteData } from "@usehyperion/plugin";
import { SvelteMap } from "svelte/reactivity";

import type { EntitlementKind, PaintObject } from "./types";

export const COSMETICS_TTL = 24 * 60 * 60;

export interface Paint {
	name: string;
	css: string;
}

/**
 * The id of each kind of cosmetic a user has equipped.
 */
interface UserCosmetics extends Partial<Record<EntitlementKind, string>> {
	seenAt: number;
}

export interface CosmeticsSnapshot {
	badges: [string, BadgeData][];
	paints: [string, Paint][];
	personalSets: [string, EmoteData[]][];
	users: [string, UserCosmetics][];
}

export class Cosmetics {
	public readonly badges = new Map<string, BadgeData>();
	public readonly paints = new SvelteMap<string, Paint>();
	public readonly personalSets = new SvelteMap<string, EmoteData[]>();
	public readonly users = new SvelteMap<string, UserCosmetics>();

	public equip(userId: string, kind: EntitlementKind, id: string) {
		this.users.set(userId, {
			...this.users.get(userId),
			[kind]: id,
			seenAt: Date.now(),
		});
	}

	/**
	 * Removes the cosmetic from the user unless it has been replaced already.
	 */
	public unequip(userId: string, kind: EntitlementKind, id: string) {
		const user = this.users.get(userId);

		if (user?.[kind] === id) {
			this.users.set(userId, { ...user, [kind]: undefined });
		}
	}

	/**
	 * The paint the user has equipped.
	 */
	public paint(userId: string) {
		const id = this.users.get(userId)?.PAINT;
		return id ? this.paints.get(id) : undefined;
	}

	/**
	 * The emote with the given name in the user's personal emote set.
	 */
	public personalEmote(userId: string, name: string) {
		const setId = this.users.get(userId)?.EMOTE_SET;

		return setId
			? this.personalSets.get(setId)?.find((emote) => emote.displayName === name)
			: undefined;
	}

	/**
	 * The recently seen users and the cosmetics they have equipped.
	 */
	public snapshot(): CosmeticsSnapshot {
		const oldest = Date.now() - COSMETICS_TTL * 1000;
		const users = [...this.users].filter(([, user]) => user.seenAt > oldest);

		const equipped = new Set(
			users.flatMap(([, user]) => [user.BADGE, user.PAINT, user.EMOTE_SET]),
		);

		return {
			badges: [...this.badges].filter(([id]) => equipped.has(id)),
			paints: [...this.paints].filter(([id]) => equipped.has(id)),
			personalSets: [...this.personalSets].filter(([id]) => equipped.has(id)),
			users,
		};
	}

	public restore(snapshot: CosmeticsSnapshot) {
		for (const [id, badge] of snapshot.badges) {
			this.badges.set(id, badge);
		}

		for (const [id, paint] of snapshot.paints) {
			this.paints.set(id, paint);
		}

		for (const [id, emotes] of snapshot.personalSets) {
			this.personalSets.set(id, emotes);
		}

		for (const [id, user] of snapshot.users) {
			this.users.set(id, user);
		}
	}
}

function toRgb(decimal: number) {
	const r = (decimal >>> 24) & 255;
	const g = (decimal >>> 16) & 255;
	const b = (decimal >>> 8) & 255;
	const a = (decimal & 255) / 255;

	return `rgb(${r} ${g} ${b} / ${a.toFixed(2)})`;
}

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
		"background-color: currentcolor",
		`background-image: ${cssFunction}(${args.join(", ")})`,
		"background-size: 100% 100%",
		"background-clip: text",
		`filter: ${shadows.join(" ")}`,
		"-webkit-text-fill-color: transparent",
	].join(";");
}
