export interface User {
	/**
	 * The Twitch user id.
	 */
	readonly id: string;

	/**
	 * The lowercase Twitch login name.
	 */
	readonly username: string;

	/**
	 * The name shown in chat. The capitalization may differ from the username, and it may include a
	 * localized name if the user enabled those.
	 */
	readonly displayName: string;

	/**
	 * The CSS color of the user's name, after the app's readability adjustments.
	 */
	readonly color: string;
}

export interface Channel {
	/**
	 * The Twitch user id of the channel owner.
	 */
	readonly id: string;

	/**
	 * The channel owner.
	 */
	readonly user: User;
}

export interface Emote {
	/**
	 * The name of the provider that supplied the emote, e.g. `Twitch`.
	 */
	readonly provider: string;

	/**
	 * The emote's id from its provider.
	 */
	readonly id: string;

	/**
	 * The name the provider gives the emote.
	 */
	readonly name: string;

	/**
	 * A different name the emote has in one channel, if the channel renamed it.
	 */
	alias?: string;

	/**
	 * The name that users see and type. Set it to the alias if there is one, and to the name if
	 * there is not.
	 */
	displayName: string;

	/**
	 * The width of the source image in pixels.
	 */
	readonly width: number;

	/**
	 * The height of the source image in pixels.
	 */
	readonly height: number;

	/**
	 * The width in pixels that the emote takes up in a chat message. It can be different from the
	 * image width.
	 */
	readonly displayWidth: number;

	/**
	 * The height in pixels that the emote takes up in a chat message.
	 */
	readonly displayHeight: number;

	/**
	 * The image candidates for the `srcset` attribute. Each entry has the format `<url>
	 * <density>x`, for example `https://cdn.example/1x 1x`.
	 */
	readonly srcset: string[];
	readonly staticSrcset?: string[];

	/**
	 * When true, the emote has no width of its own and the app draws it on top of the emote before
	 * it.
	 */
	readonly zeroWidth?: boolean;
}
