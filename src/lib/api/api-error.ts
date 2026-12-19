// Every failure the API answers with: a status and `{ code, message }`. The client shows
// a translated message for the code; `message` is English, for whoever reads the raw
// answer, such as a script (REQ-71-3).
import { Schema } from 'effect';

/** The codes, defined once (docs/rules/code-style.md, "Fixed value sets"). */
export const API_ERROR_CODE = {
	notFound: 'not_found',
	invalidInput: 'invalid_input',
	providerAuth: 'provider_auth',
	providerPermission: 'provider_permission',
	rateLimited: 'rate_limited',
	invalidAiResponse: 'invalid_ai_response',
	aiNoImage: 'ai_no_image',
	aiNoPanels: 'ai_no_panels',
	providerError: 'provider_error',
	contentRefused: 'content_refused',
} as const;

const fields = <const Code extends string>(code: Code) => ({
	code: Schema.Literal(code),
	message: Schema.String,
});

/** The body every unknown path under /api gets (REQ-033). */
export const NotFoundBodySchema = Schema.Struct(fields(API_ERROR_CODE.notFound));

/** A field rule or a missing header; nothing was sent to the AI. */
export class InvalidInputError extends Schema.TaggedError<InvalidInputError>()(
	'InvalidInputError',
	{
		...fields(API_ERROR_CODE.invalidInput),
		/** The messages for each field, by its top-level name ('' for the whole body). */
		fieldErrors: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.String))),
	},
	{ httpApiStatus: 400 },
) {}

/** No key, or a key the provider rejects. */
export class ProviderAuthError extends Schema.TaggedError<ProviderAuthError>()(
	'ProviderAuthError',
	fields(API_ERROR_CODE.providerAuth),
	{ httpApiStatus: 401 },
) {}

export class ProviderPermissionError extends Schema.TaggedError<ProviderPermissionError>()(
	'ProviderPermissionError',
	fields(API_ERROR_CODE.providerPermission),
	{ httpApiStatus: 403 },
) {}

export class RateLimitedError extends Schema.TaggedError<RateLimitedError>()(
	'RateLimitedError',
	fields(API_ERROR_CODE.rateLimited),
	{ httpApiStatus: 429 },
) {}

/** The provider answered, but not with data that fits the contract. */
export class InvalidAiResponseError extends Schema.TaggedError<InvalidAiResponseError>()(
	'InvalidAiResponseError',
	fields(API_ERROR_CODE.invalidAiResponse),
	{ httpApiStatus: 502 },
) {}

/** An image request came back without an image, twice (REQ-185-1). */
export class AiNoImageError extends Schema.TaggedError<AiNoImageError>()(
	'AiNoImageError',
	fields(API_ERROR_CODE.aiNoImage),
	{ httpApiStatus: 502 },
) {}

/** The AI answered with no panels, often for a page it couldn't open (REQ-762-2). */
export class AiNoPanelsError extends Schema.TaggedError<AiNoPanelsError>()(
	'AiNoPanelsError',
	fields(API_ERROR_CODE.aiNoPanels),
	{ httpApiStatus: 502 },
) {}

/** The provider failed in a way the user can only retry. */
export class ProviderError extends Schema.TaggedError<ProviderError>()(
	'ProviderError',
	fields(API_ERROR_CODE.providerError),
	{ httpApiStatus: 502 },
) {}

/** The provider's safety system refused the request: other words may get through (#756). */
export class AiRefusedError extends Schema.TaggedError<AiRefusedError>()(
	'AiRefusedError',
	fields(API_ERROR_CODE.contentRefused),
	{ httpApiStatus: 422 },
) {}

/** What a generation endpoint may fail with once its input is accepted. */
export const GenerationErrors = [
	ProviderAuthError,
	ProviderPermissionError,
	RateLimitedError,
	InvalidAiResponseError,
	AiNoImageError,
	AiNoPanelsError,
	AiRefusedError,
	ProviderError,
] as const;

/** What checking a key may fail with besides a body that doesn't decode (REQ-028). */
export const KeyCheckErrors = [
	ProviderAuthError,
	ProviderPermissionError,
	RateLimitedError,
	ProviderError,
] as const;
