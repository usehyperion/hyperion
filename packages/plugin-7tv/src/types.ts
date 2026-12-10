import type { Emote, EmoteData } from "@usehyperion/plugin";

/**
 * An emote linked in chat, with what its embed shows.
 */
export interface EmbeddedEmote extends EmoteData {
	listed: boolean;
	owner: string | null;
}

export type EmoteUpdate = { emote: Emote } & (
	| { action: "added" | "removed" }
	| { action: "renamed"; oldName: string }
);

export interface EmoteEmbedData {
	id: string;
	fetch: (id: string) => Promise<EmbeddedEmote | null>;
}

// The payloads of the 7TV EventAPI events the plugin subscribes to.

interface EventObject {
	id: string;
	name: string;
}

export interface HostFile {
	format: string;
	frame_count: number;
	width: number;
	height: number;
	name: string;
	static_name: string;
}

export interface Host {
	url: string;
	files: HostFile[];
}

interface EmoteObject {
	name: string;
	listed: boolean;
	flags: number;
	host: Host;
	owner: SevenTvUser;
}

export interface EmoteChange extends EventObject {
	data: EmoteObject;
}

interface Connection {
	id: string;
	platform: "TWITCH" | "KICK" | "YOUTUBE" | "DISCORD";
	username: string;
	display_name: string;
}

interface UserStyle {
	color: number;
	badge_id: string;
	paint_id: string;
}

export interface SevenTvUser {
	id: string;
	avatar_url: string;
	username: string;
	display_name: string;
	role_ids: string[];
	connections: Connection[];
	style: UserStyle;
}

interface BadgeObject extends EventObject {
	host: Host;
	tooltip: string;
}

interface BadgeCosmetic {
	id: string;
	kind: "BADGE";
	data: BadgeObject;
}

interface PaintShadow {
	color: number;
	radius: number;
	x_offset: number;
	y_offset: number;
}

interface PaintStop {
	color: number;
	at: number;
}

export interface PaintObject extends EventObject {
	angle: number;
	color: number | null;
	function: "LINEAR_GRADIENT" | "RADIAL_GRADIENT" | "URL";
	image_url: string;
	shape: "circle" | "ellipse";
	repeat: boolean;
	shadows: PaintShadow[];
	stops: PaintStop[];
}

interface PaintCosmetic {
	id: string;
	kind: "PAINT";
	data: PaintObject;
}

interface EmoteSetCreate extends EventObject {
	capacity: number;
	flags: number;
	immutable: boolean;
	privileged: boolean;
	tags: string;
	owner: SevenTvUser;
}

interface Entitlement {
	id: string;
	kind: "BADGE" | "PAINT" | "EMOTE_SET";
	ref_id: string;
	user: SevenTvUser;
}

interface ChangeField<K, T, N> {
	key: string;
	old_value: K extends "pulled" | "updated" ? T : null;
	value: N extends true ? ChangeField<K, T, false>[] : T;
}

interface ChangeMap<T, N = false> {
	id: string;
	kind: number;
	actor: SevenTvUser;
	pushed?: ChangeField<"pushed", T, N>[];
	pulled?: ChangeField<"pulled", T, N>[];
	updated?: ChangeField<"updated", T, N>[];
}

export interface EventMap {
	"cosmetic.create": BadgeCosmetic | PaintCosmetic;
	"emote_set.create": EmoteSetCreate;
	"emote_set.update": ChangeMap<EmoteChange>;
	"entitlement.create": Entitlement;
	"entitlement.delete": Entitlement;
	"user.update": ChangeMap<EventObject | null, true>;
}

interface Bodies {
	"cosmetic.create": { object: EventMap["cosmetic.create"] };
	"emote_set.create": { object: EventMap["emote_set.create"] };
	"emote_set.update": EventMap["emote_set.update"];
	"entitlement.create": { object: EventMap["entitlement.create"] };
	"entitlement.delete": { object: EventMap["entitlement.delete"] };
	"user.update": EventMap["user.update"];
}

export type Dispatch = {
	[K in keyof Bodies]: { type: K; body: Bodies[K] };
}[keyof Bodies];

export function twitchConnection(user: SevenTvUser) {
	return user.connections.find((c) => c.platform === "TWITCH");
}

export function fileUrl(host: Host, file: HostFile) {
	return `https:${host.url}/${file.name}`;
}
