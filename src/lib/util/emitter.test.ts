import { describe, expect, it, vi } from "vite-plus/test";

import { log } from "#lib/log.js";

import { Emitter } from "./emitter";

vi.mock("#lib/log.js", () => ({
	log: { error: vi.fn() },
}));

interface Events {
	ping: [value: number];
}

describe("Emitter", () => {
	it("calls the remaining listeners after one throws", () => {
		const emitter = new Emitter<Events>();
		const after = vi.fn();

		emitter.on("ping", () => {
			throw new Error("boom");
		});
		emitter.on("ping", after);
		emitter.emit("ping", 1);

		expect(after).toHaveBeenCalledWith(1);
		expect(log.error).toHaveBeenCalled();
	});

	it("logs instead of throwing when emitting to one listener", () => {
		const emitter = new Emitter<Events>();
		const other = vi.fn();

		emitter.on("ping", other);

		expect(() =>
			emitter.emitTo(
				"ping",
				() => {
					throw new Error("boom");
				},
				1,
			),
		).not.toThrow();

		expect(other).not.toHaveBeenCalled();
		expect(log.error).toHaveBeenCalled();
	});
});
