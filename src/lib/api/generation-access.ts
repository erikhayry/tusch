// How a script reaches the generation endpoints: its OpenAI key as `Authorization: Bearer`
// and its models as two headers, used for that request alone (REQ-71-2, REQ-358-1).
import { Context, Effect, Schema } from 'effect';
import { HttpApiMiddleware } from 'effect/http-api';
import { InvalidInputError, ProviderAuthError } from './api-error';

export const TEXT_MODEL_HEADER = 'X-OpenAI-Text-Model';
export const IMAGE_MODEL_HEADER = 'X-OpenAI-Image-Model';

/** The AI providers a key can belong to. Every request that names none is OpenAI. */
export const AiProviderSchema = Schema.Literals(['openai', 'google']);
export type AiProvider = typeof AiProviderSchema.Type;
export const OPENAI_PROVIDER: AiProvider = 'openai';

/** The key, its provider and the models one request was sent with; never stored. */
export const AiCredentialsSchema = Schema.Struct({
	apiKey: Schema.String,
	provider: AiProviderSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed(OPENAI_PROVIDER))),
	textModel: Schema.String,
	imageModel: Schema.String,
});
export type AiCredentials = typeof AiCredentialsSchema.Type;

/** The credentials of the request being handled, which the middleware provides. */
export class RequestCredentials extends Context.Service<RequestCredentials, AiCredentials>()(
	'tusch/RequestCredentials',
) {}

/**
 * Checks the key, then the models, before the body is read, so no AI request is made
 * without them; a body that doesn't decode is then `invalid_input` with its field errors.
 */
export class GenerationAccess extends HttpApiMiddleware.Service<
	GenerationAccess,
	{ provides: RequestCredentials; requires: never }
>()('tusch/GenerationAccess', { error: [ProviderAuthError, InvalidInputError] }) {}
