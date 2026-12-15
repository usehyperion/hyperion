import type { SettingsCategory } from "#lib/components/settings/schema/types.ts";
import { IconNotifications } from "#lib/icons.ts";

export default {
	order: 35,
	label: "Notifications",
	icon: IconNotifications,
	fields: [
		{
			type: "group",
			fields: [
				{
					id: "notifications.mentions",
					type: "switch",
					label: "Mentions",
					description:
						"Send a notification when someone mentions you in a joined channel you aren't viewing.",
					keywords: ["ping", "alert"],
				},
				{
					id: "notifications.whispers",
					type: "switch",
					label: "Whispers",
					description:
						"Send a notification when you receive a whisper in a thread you aren't viewing.",
					keywords: ["dm", "direct message", "alert"],
				},
			],
		},
		{
			type: "group",
			label: "Privacy",
			fields: [
				{
					id: "notifications.preview",
					type: "switch",
					label: "Show message content",
					description:
						"Include the message in notifications. When disabled, only who sent it is shown.",
					keywords: ["preview", "body", "hide"],
				},
			],
		},
	],
} satisfies SettingsCategory;
