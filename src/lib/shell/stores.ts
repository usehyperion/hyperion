import { RuneStore } from "@tauri-store/svelte";

import type { User } from "#lib/graphql/twitch.ts";
import type { StoredLayout } from "#lib/splits/types.ts";
import { restoreLayout } from "#lib/splits/layout.ts";

export interface RecentSearch {
	id: string;
	login: string;
	displayName: string;
	profileImageURL: string;
	isLive: boolean;
	streamTitle: string | null;
}

interface Storage {
	[key: string]: unknown;
	user: User | null;
	layout: StoredLayout | null;
	pinned: string[];
	recentSearches: RecentSearch[];
	sidebarCollapsed: boolean;
}

export const storage = new RuneStore<Storage>(
	"storage",
	{
		user: null,
		layout: null,
		pinned: [],
		recentSearches: [],
		sidebarCollapsed: true,
	},
	{
		autoStart: true,
		hooks: {
			beforeFrontendSync: (state) => {
				state.layout = restoreLayout(state.layout);
				return state;
			},
		},
	},
);
