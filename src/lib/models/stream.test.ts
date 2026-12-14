import { describe, expect, it } from "vite-plus/test";

import type { StreamSource } from "./stream.svelte.ts";
import { Stream } from "./stream.svelte.ts";

function source(data: object) {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return data as unknown as StreamSource;
}

const live = source({
	stream: {
		title: "Live now",
		viewersCount: 42,
		previewImageURL: "https://example.com/preview.jpg",
		freeformTags: [{ name: "English" }],
		createdAt: "2026-01-01T00:00:00Z",
		game: {
			slug: "chatting",
			displayName: "Just Chatting",
		},
	},
	channel: {
		guestStarSessionCall: {
			guests: [
				{
					user: {
						id: "guest",
						displayName: "Guest",
						stream: {
							viewersCount: 5,
						},
					},
				},
			],
		},
	},
});

describe("Stream", () => {
	it("drops live-only data when updated to offline", () => {
		const stream = new Stream("channel", live);

		stream.update(
			source({
				broadcastSettings: {
					title: "Offline title",
					game: null,
				},
			}),
		);

		expect(stream.live).toBe(false);
		expect(stream.title).toBe("Offline title");
		expect(stream.viewers).toBe(0);
		expect(stream.tags).toEqual([]);
		expect(stream.thumbnailUrl).toBeNull();
		expect(stream.guests.size).toBe(0);
	});

	it("marks a placeholder stream as loaded once updated", () => {
		const stream = Stream.empty("channel");
		stream.update(live);

		expect(stream.loaded).toBe(true);
		expect(stream.guests.get("guest")?.viewers).toBe(5);
	});
});
