import { createRawSnippet, mount, unmount } from "svelte";
import { expect, it } from "vite-plus/test";

import ReverseScroll from "#lib/components/ReverseScroll.svelte";
import { settle } from "#test/helpers/render.ts";

interface Item {
	id: number;
	color: string | null;
}

const row = createRawSnippet<[Item, number]>(() => ({ render: () => "<div></div>" }));

/**
 * Where each marker ends, as a percentage of the scroll height.
 */
function markerEnds(target: HTMLElement) {
	return [...target.querySelectorAll<HTMLElement>(".gutter-marker")].map(
		(marker) => Number.parseFloat(marker.style.top) + Number.parseFloat(marker.style.height),
	);
}

it("marks items added while scrolled up, where nothing new is measured", async () => {
	const items = $state<Item[]>(
		Array.from({ length: 100 }, (_, id) => ({ id, color: id === 10 ? "red" : null })),
	);

	const target = document.createElement("div");
	document.body.append(target);

	const list = mount(ReverseScroll<Item>, {
		target,
		props: {
			class: "list",
			data: items,
			getKey: (item) => item.id,
			getMarkerColor: (item) => item.color,
			children: row,
		},
	});

	await settle();

	expect(markerEnds(target)).toHaveLength(1);

	// virtua ignores scrolling until its own scroll to the bottom ends, 150ms after it started.
	await new Promise((resolve) => setTimeout(resolve, 200));
	target.querySelector(".list")!.scrollTo({ top: 0 });
	await settle();

	items.push({ id: 100, color: "blue" });
	await settle();

	// The last item ends where the list does.
	expect(markerEnds(target)).toEqual([expect.any(Number), expect.closeTo(100)]);

	await unmount(list);
	target.remove();
});
