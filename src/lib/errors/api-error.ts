import { FetchError } from "ofetch";

/**
 * Whether a request was cancelled or timed out. ofetch wraps those errors in a `FetchError` with
 * the original as its cause.
 */
export function isAbortError(error: unknown): boolean {
	if (!(error instanceof Error)) {
		return false;
	}

	return (
		error.name === "AbortError" || error.name === "TimeoutError" || isAbortError(error.cause)
	);
}

export class ApiError extends Error {
	public static from(error: unknown): ApiError {
		if (error instanceof ApiError) {
			return error;
		}

		if (isAbortError(error)) {
			return new ApiError(408, "Request timed out");
		}

		if (error instanceof FetchError && error.status) {
			const message = ApiError.#messageFrom(error.data) ?? error.statusText ?? error.message;

			return new ApiError(error.status, message);
		}

		return new ApiError(0, error instanceof Error ? error.message : "Network request failed");
	}

	static #messageFrom(body: unknown): string | undefined {
		if (body && typeof body === "object" && "message" in body) {
			const { message } = body;

			if (typeof message === "string" && message) {
				return message;
			}
		}

		return undefined;
	}

	public constructor(
		/**
		 * The HTTP status code of the failed request. A value of `0` indicates a network failure
		 * with no response.
		 */
		public readonly status: number,
		message: string,
	) {
		super(message);

		this.name = "ApiError";
	}
}
