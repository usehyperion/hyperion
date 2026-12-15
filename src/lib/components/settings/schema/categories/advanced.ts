import type { SettingsCategory } from "#lib/components/settings/schema/types.ts";
import Cache from "#lib/components/settings/custom/Cache.svelte";
import { IconAdvanced } from "#lib/icons.ts";
import { LOG_LEVELS } from "#lib/log.ts";

export default {
	order: 9999,
	label: "Advanced",
	icon: IconAdvanced,
	fields: [
		{
			type: "group",
			label: "Logs",
			fields: [
				{
					id: "advanced.logs.level",
					type: "select",
					label: "Level",
					description:
						"Set the verbosity of application logs. Higher levels provide more detailed information for debugging but may quickly grow in size.",
					items: LOG_LEVELS.map((level) => ({
						label: level.charAt(0).toUpperCase() + level.slice(1),
						value: level,
					})),
				},
			],
		},
		{
			type: "group",
			label: "Cache",
			fields: [
				{
					id: "advanced.cache.clear",
					type: "custom",
					label: "Clear",
					description: "Clear the application cache to free up space or resolve issues.",
					component: Cache,
				},
			],
		},
	],
} satisfies SettingsCategory;
