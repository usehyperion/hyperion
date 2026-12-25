import type { Pane, Split, SplitDirection, SplitNode } from "./types";

/**
 * A box in the layout as fractions of its size, from 0 to 1.
 */
export interface Rect {
	left: number;
	top: number;
	width: number;
	height: number;
}

export interface PaneFrame<T> {
	pane: Pane<T>;
	rect: Rect;
}

export interface SplitFrame<T> {
	split: Split<T>;
	rect: Rect;
}

export interface Geometry<T> {
	panes: PaneFrame<T>[];
	splits: SplitFrame<T>[];
}

const EPSILON = 0.001;

/**
 * Computes where every pane and split of the tree is.
 */
export function measure<T>(root: SplitNode<T> | null): Geometry<T> {
	const geometry: Geometry<T> = { panes: [], splits: [] };

	function visit(node: SplitNode<T>, rect: Rect) {
		if (node.type === "pane") {
			geometry.panes.push({ pane: node, rect });
			return;
		}

		geometry.splits.push({ split: node, rect });

		if (node.axis === "horizontal") {
			const width = rect.width * node.ratio;

			visit(node.before, { ...rect, width });
			visit(node.after, { ...rect, left: rect.left + width, width: rect.width - width });
		} else {
			const height = rect.height * node.ratio;

			visit(node.before, { ...rect, height });
			visit(node.after, { ...rect, top: rect.top + height, height: rect.height - height });
		}
	}

	if (root) {
		visit(root, { left: 0, top: 0, width: 1, height: 1 });
	}

	return geometry;
}

/**
 * The pane next to the given one in a direction, preferring the one that shares the most of the
 * edge between them.
 */
export function neighbor<T>(frames: PaneFrame<T>[], paneId: string, direction: SplitDirection) {
	const from = frames.find(({ pane }) => pane.id === paneId)?.rect;

	if (!from) {
		return null;
	}

	const horizontal = direction === "left" || direction === "right";
	let best: Pane<T> | null = null;
	let most = EPSILON;

	for (const { pane, rect } of frames) {
		const shared = horizontal
			? overlap(from.top, from.height, rect.top, rect.height)
			: overlap(from.left, from.width, rect.left, rect.width);

		if (touches(from, rect, direction) && shared > most) {
			best = pane;
			most = shared;
		}
	}

	return best;
}

function touches(from: Rect, to: Rect, direction: SplitDirection) {
	switch (direction) {
		case "left":
			return Math.abs(to.left + to.width - from.left) < EPSILON;
		case "right":
			return Math.abs(from.left + from.width - to.left) < EPSILON;
		case "up":
			return Math.abs(to.top + to.height - from.top) < EPSILON;
		case "down":
			return Math.abs(from.top + from.height - to.top) < EPSILON;
	}
}

function overlap(a: number, aSize: number, b: number, bSize: number) {
	return Math.min(a + aSize, b + bSize) - Math.max(a, b);
}

/**
 * The side of the box that the point is near, or `null` in the middle. The box and the point are in
 * pixels.
 */
export function edgeAt(box: Rect, x: number, y: number): SplitDirection | null {
	const horizontal = Math.max(80, box.width * 0.25);
	const vertical = Math.max(80, box.height * 0.25);

	if (x < box.left + horizontal) {
		return "left";
	}

	if (x > box.left + box.width - horizontal) {
		return "right";
	}

	if (y < box.top + vertical) {
		return "up";
	}

	if (y > box.top + box.height - vertical) {
		return "down";
	}

	return null;
}
