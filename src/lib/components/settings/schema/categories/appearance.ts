import type { SettingsCategory } from "#lib/components/settings/schema/types.ts";
import Custom from "#lib/components/settings/custom/theme/Custom.svelte";
import Default from "#lib/components/settings/custom/theme/Default.svelte";
import { IconAppearance } from "#lib/icons.ts";

export default {
	order: 10,
	label: "Appearance",
	icon: IconAppearance,
	fields: [
		{
			id: "appearance.default",
			type: "custom",
			label: "Default theme",
			component: Default,
		},
		{
			id: "appearance.theme",
			type: "custom",
			label: "Custom theme",
			description:
				"Completely customize the appearance of the application with CSS. Make your own or download themes created by the community.",
			component: Custom,
		},
	],
} satisfies SettingsCategory;
