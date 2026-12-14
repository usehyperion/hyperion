import type { DragEndEvent, DragMoveEvent, DragOverEvent, DragStartEvent } from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";

import { app } from "#lib/app.svelte.ts";
import { storage } from "#lib/shell/stores.ts";

import type { DragData, DropData } from "./types";

function dropData(target: DragOverEvent["operation"]["target"]): DropData | null {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return target ? (target.data as DropData) : null;
}

function updateDropTarget({ operation }: DragOverEvent | DragMoveEvent) {
	app.splits.updateDropTarget(
		dropData(operation.target),
		operation.position?.current,
		operation.target?.element,
	);
}

export function onDragStart(event: DragStartEvent) {
	const source = event.operation.source;

	if (source?.type === "tab" || source?.type === "channel") {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion
		app.splits.startDrag(source.data as DragData);
	}
}

export function onDragOver(event: DragOverEvent) {
	const { source, target } = event.operation;

	if (source?.type === "pinned") {
		if (target?.type === "pinned") {
			storage.state.pinned = move(storage.state.pinned, event);
		}

		return;
	}

	updateDropTarget(event);
}

export function onDragMove(event: DragMoveEvent) {
	// A pane is a single droppable, so moving between its edge zones does not
	// fire `dragover`
	if (event.operation.source?.type === "pinned") {
		return;
	}

	updateDropTarget(event);
}

export function onDragEnd(event: DragEndEvent) {
	app.splits.endDrag(event.operation.canceled ? null : dropData(event.operation.target));
}
