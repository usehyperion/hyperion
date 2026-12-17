import type { SettingsCategory } from "#lib/components/settings/schema/types.ts";
import { IconChat } from "#lib/icons.ts";
import { settings } from "#lib/settings.ts";

export default {
	order: 20,
	label: "Chat",
	icon: IconChat,
	fields: [
		{
			type: "group",
			fields: [
				{
					id: "chat.hideScrollbar",
					type: "switch",
					label: "Hide scrollbar",
					description: "Toggle the visibility of the scrollbar.",
				},
				{
					id: "chat.newSeparator",
					type: "switch",
					label: "New messages separator",
					description: "Show a separator for new messages when the window loses focus.",
				},
				{
					id: "chat.embeds",
					type: "switch",
					label: "Enable embeds",
					description: "Show embedded content for supported links.",
				},
				{
					id: "chat.gifs",
					type: "switch",
					label: "Enable GIFs",
					description:
						"Show GIFs sent in chat. When disabled, only their alt text is shown.",
				},
				{
					id: "chat.sendButton",
					type: "switch",
					label: "Show send button",
					description: "Show a button in the message box for sending messages.",
				},
			],
		},
		{
			type: "group",
			label: "Usernames",
			fields: [
				{
					id: "chat.usernames.localized",
					type: "switch",
					label: "Display localized names",
					description:
						"Show the user's localized display name if they have their Twitch language set to Arabic, Chinese, Japanese, or Korean.",
				},
				{
					id: "chat.usernames.readable",
					type: "switch",
					label: "Readable name colors",
					description:
						"Lightens or darkens the color of usernames based on the current theme. This does not apply to paints from plugins such as 7TV.",
				},
				{
					id: "chat.usernames.randomColor",
					type: "switch",
					label: "Assign random colors",
					description:
						"Assign a random Twitch color to usernames that do not have a color set.",
				},
				{
					id: "chat.usernames.mentionStyle",
					type: "radio",
					label: "Mention style",
					description:
						"Choose how mentions in messages are displayed. Painted mentions use paints from plugins such as 7TV, and fall back to the user's color if they have none.",
					items: [
						{ label: "None", value: "none" },
						{ label: "Colored", value: "colored" },
						{ label: "Painted", value: "painted" },
					],
				},
			],
		},
		{
			type: "group",
			label: "Emotes",
			fields: [
				{
					id: "chat.emotes.padding",
					type: "slider",
					label: "Padding",
					description: "Adjust the horizontal spacing around emotes in chat.",
					formatValue: (value) => `${value}px`,
					showSteps: true,
					min: 0,
					max: 10,
					step: 1,
				},
				{
					id: "chat.emotes.animated",
					type: "switch",
					label: "Animate emotes",
					description: "Show animated emotes when a supported format is available.",
				},
				{
					id: "chat.emotes.inputPreviews",
					type: "switch",
					label: "Preview emotes while typing",
					description: "Show emotes as images in the message box as you type.",
				},
			],
		},
		{
			type: "group",
			label: "Messages",
			fields: [
				{
					id: "chat.messages.spacing",
					type: "radio",
					label: "Spacing",
					description: "Adjust the vertical space around each message.",
					items: [
						{ label: "Compact", value: "compact" },
						{ label: "Cozy", value: "cozy" },
						{ label: "Comfortable", value: "comfortable" },
					],
				},
				{
					id: "chat.messages.duplicateBypass",
					type: "switch",
					label: "Bypass duplicate message warning",
					description:
						"Allows you to send identical messages even if you're not a moderator or a VIP.",
				},
				{
					type: "group",
					label: "History",
					fields: [
						{
							id: "chat.messages.history.enabled",
							type: "switch",
							label: "Fetch recent messages upon joining a channel",
							description:
								"This feature uses a [third-party API](https://recent-messages.robotty.de/) that temporarily stores the messages sent in joined channels. To opt-out, disable this setting.",
						},
						{
							id: "chat.messages.history.limit",
							type: "slider",
							label: "Limit",
							description:
								"Change how many previous messages to load when joining a channel.",
							min: 0,
							max: 800,
							step: 50,
							disabled: () => !settings.state["chat.messages.history.enabled"],
						},
						{
							id: "chat.messages.history.separator",
							type: "switch",
							label: "Separate recent messages",
							description: "Show a separator between recent and live messages.",
						},
					],
				},
				{
					type: "group",
					label: "Timestamps",
					fields: [
						{
							id: "chat.messages.timestamps.show",
							type: "switch",
							label: "Show timestamps next to messages",
						},
						{
							id: "chat.messages.timestamps.format",
							type: "radio",
							label: "Format",
							items: [
								{ label: "Auto", value: "auto" },
								{ label: "12-hour", value: "12" },
								{ label: "24-hour", value: "24" },
								{ label: "Custom", value: "custom" },
							],
							disabled: () => !settings.state["chat.messages.timestamps.show"],
						},
						{
							id: "chat.messages.timestamps.customFormat",
							type: "input",
							label: "Custom format",
							description:
								"Formats use the same [tokens](https://day.js.org/docs/en/display/format) as [Day.js](https://day.js.org/en). Localized formats are also enabled.",
							placeholder: "e.g. HH:mm:ss",
							disabled: () =>
								settings.state["chat.messages.timestamps.format"] !== "custom",
						},
					],
				},
			],
		},
	],
} satisfies SettingsCategory;
