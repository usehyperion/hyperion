import type { PluginHttp } from "@usehyperion/plugin";
import type { FragmentOf, TadaDocumentNode } from "gql.tada";
import { initGraphQLTada } from "gql.tada";
import { print } from "graphql-web-lite";

import type { introspection } from "./gql-env";

const ENDPOINT = "https://7tv.io/v4/gql";

const gql = initGraphQLTada<{
	disableMasking: true;
	introspection: introspection;
	scalars: {
		Id: string;
		DateTime: string;
	};
}>();

type GqlResponse<T> =
	| {
			data: T;
			errors?: never;
	  }
	| {
			data?: never;
			errors: { message: string }[];
	  };

export type Query = <T, V>(
	document: TadaDocumentNode<T, V>,
	variables?: V,
	signal?: AbortSignal,
) => Promise<T>;

export function createQuery(http: PluginHttp): Query {
	return async function query<T, V>(
		document: TadaDocumentNode<T, V>,
		variables?: V,
		signal?: AbortSignal,
	) {
		// @ts-expect-error - outdated types
		// oxlint-disable-next-line typescript/no-unsafe-enum-assignment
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
export type EmoteSet = FragmentOf<typeof emoteSetDetailsFragment>;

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
	`query GetGlobalEmoteSet($details: Boolean!) {
		emoteSets {
			global: emoteSet(id: "01HKQT8EWR000ESSWF3625XCS4") {
				id
				updatedAt
				...EmoteSetDetails @include(if: $details)
			}
		}
	}`,
	[emoteSetDetailsFragment],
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
