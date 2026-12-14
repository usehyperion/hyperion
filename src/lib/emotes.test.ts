import { describe, expect, it, vi } from "vite-plus/test";

import type { Emote, EmoteSet } from "./emotes.ts";
import { groupEmoteSets } from "./emotes.ts";

vi.mock(import("@tauri-apps/plugin-os"));

function set(id: string, emotes: string[]): EmoteSet {
	return {
		id,
		provider: "Twitch",
		name: "Subscriber",
		owner: { id: "owner", displayName: "Owner", avatarUrl: "" },
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		emotes: emotes.map((name) => ({ name }) as unknown as Emote),
	};
}

describe("groupEmoteSets", () => {
	it("merges same-named sets without changing the original sets", () => {
		const first = set("1", ["a"]);
		const second = set("2", ["b"]);

		const [group] = groupEmoteSets([first, second]);

		expect(group.sets).toHaveLength(1);
		expect(group.sets[0].emotes.map((emote) => emote.name)).toEqual(["a", "b"]);
		expect(first.emotes).toHaveLength(1);
		expect(second.emotes).toHaveLength(1);
	});
});
