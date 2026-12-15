/**
 * Row and viewport heights reported by {@linkcode fakeLayout}.
 */
export const ROW_HEIGHT = 24;
export const VIEWPORT_HEIGHT = 600;

function entry(target: Element) {
	// virtua positions rows absolutely; anything else is a viewport.
	const row = target instanceof HTMLElement && target.style.position === "absolute";
	const height = row ? ROW_HEIGHT : VIEWPORT_HEIGHT;

	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	return { target, contentRect: { width: 300, height } } as unknown as ResizeObserverEntry;
}

class FakeResizeObserver implements ResizeObserver {
	#callback: ResizeObserverCallback;
	#pending = new Set<Element>();

	public constructor(callback: ResizeObserverCallback) {
		this.#callback = callback;
	}

	public observe(target: Element) {
		// Real observers report new targets' sizes once, together, before the next paint.
		if (!this.#pending.size) {
			queueMicrotask(() => {
				const targets = [...this.#pending];

				this.#pending.clear();

				if (targets.length) {
					this.#callback(targets.map(entry), this);
				}
			});
		}

		this.#pending.add(target);
	}

	public unobserve(target: Element) {
		this.#pending.delete(target);
	}

	public disconnect() {
		this.#pending.clear();
	}
}

/**
 * Gives virtua lists something to measure in happy-dom, which has no layout: every viewport is
 * {@linkcode VIEWPORT_HEIGHT} tall, every row is {@linkcode ROW_HEIGHT} tall, and scrolling fires
 * `scroll` events. Also keeps cancelled transitions from failing the test run.
 */
export function fakeLayout() {
	window.ResizeObserver = FakeResizeObserver;

	// virtua skips measuring rows without an offset parent, which happy-dom never sets.
	Object.defineProperty(HTMLElement.prototype, "offsetParent", {
		configurable: true,
		get(this: HTMLElement) {
			return this.parentElement;
		},
	});

	const scrollTops = new WeakMap<Element, number>();

	// happy-dom stores the position without firing `scroll`, so virtua would never see it change.
	Object.defineProperty(HTMLElement.prototype, "scrollTop", {
		configurable: true,
		get(this: HTMLElement) {
			return scrollTops.get(this) ?? 0;
		},
		set(this: HTMLElement, value: number) {
			scrollTops.set(this, value);
			this.dispatchEvent(new Event("scroll"));
		},
	});

	// happy-dom rejects `finished` when Svelte cancels a transition, even though nothing awaits it.
	// oxlint-disable-next-line typescript/unbound-method
	const animate = Element.prototype.animate;

	Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
		const animation = animate.apply(this, args);

		animation.finished.catch(() => {});

		return animation;
	};
}
