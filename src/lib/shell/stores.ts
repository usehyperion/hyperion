import { RuneStore } from "@tauri-store/svelte";

import type { User } from "../graphql/twitch";
import type { StoredLayout } from "../splits/types";

import { restoreLayout } from "../splits/layout";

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
	accounts: User[];
	layout: StoredLayout | null;
	pinned: string[];
	recentSearches: RecentSearch[];
	sidebarCollapsed: boolean;
}

export const storage = new RuneStore<Storage>(
	"storage",
	{
		user: null,
		accounts: [],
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
