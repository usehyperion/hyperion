import type { PluginHttp } from "@usehyperion/plugin";
import { initGraphQLTada } from "gql.tada";
import type { FragmentOf, ResultOf, TadaDocumentNode } from "gql.tada";
import { print } from "graphql-web-lite";

const ENDPOINT = "https://7tv.io/v4/gql";

const gql = initGraphQLTada<{
	disableMasking: true;
	introspection: import("./7tv-env").introspection;
	scalars: {
		Id: string;
		DateTime: string;
	};
}>();

type GqlResponse<T> = { data: T; errors?: never } | { data?: never; errors: { message: string }[] };

type NonNullableDeep<T, P extends string> = P extends `${infer K}.${infer R}`
	? K extends keyof T
		? NonNullableDeep<NonNullable<T[K]>, R>
		: never
	: P extends keyof T
		? NonNullable<T[P]>
		: never;

export type Query = <T, V>(
	document: TadaDocumentNode<T, V>,
	variables?: V,
	signal?: AbortSignal,
) => Promise<T>;

/**
 * Runs queries against 7TV's GraphQL API.
 */
export function createQuery(http: PluginHttp): Query {
	return async function query<T, V>(
		document: TadaDocumentNode<T, V>,
		variables?: V,
		signal?: AbortSignal,
	) {
		// @ts-expect-error - outdated types
		const source: string = print(document);

		const response = await http.json<GqlResponse<T>>(ENDPOINT, {
			method: "POST",
			body: { query: source, variables },
			signal,
		});

		if (response.errors) {
			throw new AggregateError(
				response.errors.map((error) => new Error(error.message)),
				"7TV GraphQL request failed",
			);
		}

		return response.data;
	};
}

const emoteDetailsFragment = gql(`
	fragment EmoteDetails on Emote {
		id
		defaultName
		images {
			mime
			width
			height
			scale
			url
		}
		flags {
			defaultZeroWidth
		}
	}
`);

const emoteSetDetailsFragment = gql(
	`fragment EmoteSetDetails on EmoteSet {
		id
		name
		emotes {
			items {
				alias
				emote {
					...EmoteDetails
				}
			}
		}
	}`,
	[emoteDetailsFragment],
);

export type Emote = FragmentOf<typeof emoteDetailsFragment>;

export const activeEmoteSetQuery = gql(
	`query GetActiveEmoteSet($id: String!, $details: Boolean!) {
		users {
			userByConnection(platform: TWITCH, platformId: $id) {
				id
				style {
					activeEmoteSet {
						id
						updatedAt
						...EmoteSetDetails @include(if: $details)
					}
				}
			}
		}
	}`,
	[emoteSetDetailsFragment],
);

export const emoteQuery = gql(
	`query GetEmote($id: Id!) {
		emotes {
			emote(id: $id) {
				...EmoteDetails
				flags {
					publicListed
				}
				owner {
					mainConnection {
						platformDisplayName
					}
				}
			}
		}
	}`,
	[emoteDetailsFragment],
);

export const globalEmoteSetQuery = gql(
	`query GetGlobalEmoteSet {
		emoteSets {
			global: emoteSet(id: "01HKQT8EWR000ESSWF3625XCS4") {
				updatedAt
				...EmoteSetDetails
			}
		}
	}`,
	[emoteSetDetailsFragment],
);

export const globalEmoteSetVersionQuery = gql(
	`query GetGlobalEmoteSetVersion {
		emoteSets {
			global: emoteSet(id: "01HKQT8EWR000ESSWF3625XCS4") {
				id
				updatedAt
			}
		}
	}`,
);

export const userEmoteSetsQuery = gql(
	`query GetUserEmoteSets($id: String!) {
		users {
			userByConnection(platform: TWITCH, platformId: $id) {
				id
				personalEmoteSet {
					...EmoteSetDetails
				}
				specialEmoteSets {
					...EmoteSetDetails
				}
			}
		}
	}`,
	[emoteSetDetailsFragment],
);

export type ActiveEmoteSet<D = true> = Extract<
	NonNullableDeep<
		ResultOf<typeof activeEmoteSetQuery>,
		"users.userByConnection.style.activeEmoteSet"
	>,
	D extends true ? { name: string } : any
>;
