import { RuneStore } from "@tauri-store/svelte";

import type { LogLevel } from "#lib/log.js";

import type { HighlightConfig, HighlightType, KeywordHighlightConfig } from "./chat/highlights";
import type { PluginSettingKey } from "./plugins/settings";

import { defaultHighlights } from "./chat/highlights";
import { plugins } from "./plugins/internal";
import { pluginDefaults } from "./plugins/settings";

export type DeletedAppearance = "dim" | "strike" | "blur";

export type Settings = {
	"appearance.theme": string;

	"splits.leaveOnClose": boolean;

	"chat.hideScrollbar": boolean;
	"chat.newSeparator": boolean;
	"chat.embeds": boolean;
	"chat.gifs": boolean;
	"chat.badges.seventv": boolean;
	"chat.usernames.localized": boolean;
	"chat.usernames.readable": boolean;
	"chat.usernames.randomColor": boolean;
	"chat.usernames.paint": boolean;
	"chat.usernames.mentionStyle": "none" | "colored" | "painted";
	"chat.emotes.seventv": boolean;
	"chat.emotes.padding": number;
	"chat.messages.duplicateBypass": boolean;
	"chat.messages.history.enabled": boolean;
	"chat.messages.history.limit": number;
	"chat.messages.history.separator": boolean;
	"chat.messages.timestamps.show": boolean;
	"chat.messages.timestamps.format": "auto" | "12" | "24" | "custom";
	"chat.messages.timestamps.customFormat": string;

	"highlights.enabled": boolean;
	"highlights.viewers": Record<HighlightType, HighlightConfig>;
	"highlights.keywords": KeywordHighlightConfig[];

	"notifications.mentions": boolean;
	"notifications.whispers": boolean;
	"notifications.preview": boolean;

	"moderation.timeout.duration": string;
	"moderation.quickActions.show": boolean;
	"moderation.deleted.appearance": DeletedAppearance;

	"advanced.logs.level": LogLevel;
} & {
	/**
	 * Plugin settings, typed by each plugin's own schema.
	 */
	// oxlint-disable-next-line typescript/no-explicit-any
	[key: PluginSettingKey]: any;
};

const defaults: Settings = {
	"appearance.theme": "",
	"splits.leaveOnClose": true,
	"chat.hideScrollbar": false,
	"chat.newSeparator": false,
	"chat.embeds": true,
	"chat.gifs": true,
	"chat.badges.seventv": true,
	"chat.usernames.localized": true,
	"chat.usernames.readable": true,
	"chat.usernames.randomColor": false,
	"chat.usernames.paint": true,
	"chat.usernames.mentionStyle": "painted",
	"chat.emotes.seventv": true,
	"chat.emotes.padding": 0,
	"chat.messages.duplicateBypass": true,
	"chat.messages.history.enabled": true,
	"chat.messages.history.limit": 250,
	"chat.messages.history.separator": true,
	"chat.messages.timestamps.show": true,
	"chat.messages.timestamps.format": "auto",
	"chat.messages.timestamps.customFormat": "",
	"highlights.enabled": true,
	"highlights.viewers": defaultHighlights(),
	"highlights.keywords": [],
	"notifications.mentions": true,
	"notifications.whispers": true,
	"notifications.preview": true,
	"moderation.timeout.duration": "10m",
	"moderation.quickActions.show": true,
	"moderation.deleted.appearance": "dim",
	"advanced.logs.level": "info",
	...pluginDefaults(plugins),
};

export const settings = new RuneStore<Settings>("settings", defaults, {
	autoStart: true,
	hooks: {
		beforeFrontendSync: (state) => {
			// Highlight kinds added since the settings were saved get defaults.
			state["highlights.viewers"] = {
				...defaultHighlights(),
				...state["highlights.viewers"],
			};

			return state;
		},
	},
});

export function deletedAppearance(message: { deleted: boolean }) {
	return message.deleted ? settings.state["moderation.deleted.appearance"] : undefined;
}
