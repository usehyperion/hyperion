import type { PluginUi } from "@usehyperion/plugin";

import Emote from "#lib/components/emote/Emote.svelte";
import EmbedCard from "#lib/components/message/EmbedCard.svelte";
import Username from "#lib/components/user/Username.svelte";

export const pluginUi: PluginUi = {
	Username,
	Emote,
	EmbedCard,
};
