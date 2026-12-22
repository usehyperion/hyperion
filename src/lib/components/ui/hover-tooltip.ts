import type { TooltipController } from "@ui-sdk/svelte/tooltip";
import type { Attachment } from "svelte/attachments";

const DELAY = 300;

let openTimer: ReturnType<typeof setTimeout> | undefined;
let warmUntil = 0;

export function hoverTooltip<T>(
	controller: TooltipController<T>,
	payload: T,
): Attachment<HTMLElement> {
	return (element) => {
		// Moving between an element's children also fires pointerover and pointerout.
		function crossed(event: PointerEvent) {
			return !(event.relatedTarget instanceof Node && element.contains(event.relatedTarget));
		}

		function open() {
			void controller.open({ payload, anchor: element });
		}

		function show(event: PointerEvent) {
			if (!crossed(event)) {
				return;
			}

			clearTimeout(openTimer);

			if (performance.now() < warmUntil) {
				open();
			} else {
				openTimer = setTimeout(open, DELAY);
			}
		}

		function hide(event: PointerEvent) {
			if (!crossed(event)) {
				return;
			}

			clearTimeout(openTimer);

			if (controller.close()) {
				warmUntil = performance.now() + DELAY;
			}
		}

		element.addEventListener("pointerover", show);
		element.addEventListener("pointerout", hide);

		return () => {
			element.removeEventListener("pointerover", show);
			element.removeEventListener("pointerout", hide);
		};
	};
}
