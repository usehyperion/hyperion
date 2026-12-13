import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { settings } from "#lib/settings.ts";
import { ApiError } from "#lib/errors/api-error.ts";
import { MutationError } from "#lib/errors/mutation-error.ts";
import { cheermoteQuery, deleteMessageMutation, followsQuery } from "#lib/graphql/twitch.ts";

import { TwitchClient } from "./client.ts";

vi.mock(import("@tauri-apps/api/core"));
vi.mock(import("@tauri-apps/plugin-os"));
vi.mock(import("#lib/log.ts"));

vi.mock(import("#lib/settings.ts"), () => ({
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	settings: { state: {} } as unknown as typeof settings,
}));

const fetch = vi.fn<typeof globalThis.fetch>();
vi.stubGlobal("fetch", fetch);

const onRevoked = vi.fn();
let client: TwitchClient;

beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(invoke).mockResolvedValue(null);

	client = new TwitchClient(onRevoked);
	client.token = "token";
});

function respond(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

function page(ids: string[], hasNextPage: boolean) {
	return respond({
		data: {
			user: {
				follows: {
					edges: ids.map((id) => ({ node: { id }, cursor: `after-${id}` })),
					pageInfo: { hasNextPage },
				},
			},
		},
	});
}

function sentVariables(call: number) {
	const body = fetch.mock.calls[call][1]?.body;

	if (typeof body !== "string") {
		throw new Error("Expected a JSON body");
	}

	return JSON.parse(body).variables;
}

describe("TwitchClient.gql", () => {
	it("ends the session when the token is rejected", async () => {
		fetch.mockResolvedValue(respond({ message: "invalid token" }, 401));

		await expect(client.gql(cheermoteQuery, { id: "1" })).rejects.toThrow(ApiError);
		expect(onRevoked).toHaveBeenCalledOnce();
	});

	it("doesn't end a newer session when an old token is rejected", async () => {
		fetch.mockImplementation(async () => {
			client.token = "newer";
			return respond({ message: "invalid token" }, 401);
		});

		await expect(client.gql(cheermoteQuery, { id: "1" })).rejects.toThrow(ApiError);
		expect(onRevoked).not.toHaveBeenCalled();
	});

	it("doesn't send requests while signed out", async () => {
		client.token = null;

		await expect(client.gql(cheermoteQuery, { id: "1" })).rejects.toThrow(ApiError);
		expect(fetch).not.toHaveBeenCalled();
		expect(onRevoked).not.toHaveBeenCalled();
	});

	it("rejects mutations whose payload has an error", async () => {
		fetch.mockResolvedValue(
			respond({
				data: {
					deleteChatMessage: {
						error: {
							code: "FORBIDDEN",
						},
					},
				},
			}),
		);

		const result = client.gql(deleteMessageMutation, { channel: "1", message: "2" });

		await expect(result).rejects.toThrow(MutationError);
		await expect(result).rejects.toMatchObject({ code: "FORBIDDEN" });
	});

	it("shares identical queries in flight but not mutations", async () => {
		fetch.mockImplementation(async () => respond({ data: { user: null } }));

		await Promise.all([
			client.gql(cheermoteQuery, { id: "1" }),
			client.gql(cheermoteQuery, { id: "1" }),
		]);

		expect(fetch).toHaveBeenCalledOnce();

		await Promise.all([
			client.gql(deleteMessageMutation, { channel: "1", message: "2" }),
			client.gql(deleteMessageMutation, { channel: "1", message: "2" }),
		]);

		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it("rejects with the abort reason instead of a timeout when cancelled", async () => {
		const controller = new AbortController();

		fetch.mockImplementation(
			(_, init) =>
				new Promise((_resolve, reject) => {
					init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
				}),
		);

		const result = client.gql(cheermoteQuery, { id: "1" }, { signal: controller.signal });

		await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
		controller.abort();

		await expect(result).rejects.toBe(controller.signal.reason);
	});
});

describe("TwitchClient.paginate", () => {
	it("follows cursors until the last page", async () => {
		fetch.mockResolvedValueOnce(page(["a"], true)).mockResolvedValueOnce(page(["b"], false));

		const follows = await client.paginate(
			followsQuery,
			{ id: "1" },
			(data) => data.user?.follows,
		);

		expect(follows.map((follow) => follow.id)).toEqual(["a", "b"]);
		expect(sentVariables(1)).toMatchObject({ after: "after-a" });
	});

	it("stops when a page claims there's more but is empty", async () => {
		fetch.mockResolvedValue(page([], true));

		await client.paginate(followsQuery, { id: "1" }, (data) => data.user?.follows);

		expect(fetch).toHaveBeenCalledOnce();
	});
});
