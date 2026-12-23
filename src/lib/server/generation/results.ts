// What becomes of the gateway's answer: provider failures become API errors here, in one place
// (`toApiError`), and a result that doesn't fit its contract is one of them.
import { Effect, Schema } from 'effect';
import {
	AiRefusedError,
	InvalidAiResponseError,
	ProviderAuthError,
	ProviderError,
	ProviderPermissionError,
	RateLimitedError,
} from '#lib/api/api-error.ts';
import type { AiGatewayError } from '../ai/ai-gateway';

/** The one place a provider failure becomes what the API answers. */
export function toApiError({ kind, message }: AiGatewayError) {
	switch (kind) {
		case 'auth':
			return new ProviderAuthError({ code: 'provider_auth', message });
		case 'permission':
			return new ProviderPermissionError({ code: 'provider_permission', message });
		case 'rate-limit':
			return new RateLimitedError({ code: 'rate_limited', message });
		default:
			return new ProviderError({ code: 'provider_error', message });
	}
}

/** A generation request may also be refused by the provider's safety system (#756). */
export const toGenerationError = (error: AiGatewayError) =>
	error.kind === 'refused'
		? new AiRefusedError({ code: 'content_refused', message: error.message })
		: toApiError(error);

export const invalid = (message: string) =>
	new InvalidAiResponseError({ code: 'invalid_ai_response', message });

/** A result that doesn't fit its contract is the provider's answer at fault, not the request. */
export const asResult = <A, I>(schema: Schema.Codec<A, I>, value: unknown) =>
	Schema.decodeUnknownEffect(schema)(value).pipe(
		Effect.mapError(() => invalid('the answer does not make a valid result')),
	);
