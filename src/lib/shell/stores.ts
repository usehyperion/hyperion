import type { User } from "#lib/graphql/twitch.ts";
import type { Layout } from "#lib/splits/types.ts";
import { Store } from "#lib/util/store.svelte.ts";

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
	layout: Layout<unknown> | null;
	pinned: string[];
	recentSearches: RecentSearch[];
	sidebarCollapsed: boolean;
}

export const storage = new Store<Storage>("storage", {
	user: null,
	layout: null,
	pinned: [],
	recentSearches: [],
	sidebarCollapsed: true,
});
