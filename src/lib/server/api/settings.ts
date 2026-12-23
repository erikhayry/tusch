// Settings: the key and the models, each in an HttpOnly cookie on `/api`, so scripts in the
// page never read them and only the API gets them (REQ-028, REQ-029, REQ-030).
import { Effect, Layer, Option, Schema } from 'effect';
import { HttpEffect, HttpServerResponse } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { API_ERROR_CODE, ProviderAuthError } from '../../api/api-error';
import { DecodedInput } from '../../api/decoded-input';
import { TuschApi } from '../../api/tusch-api';
import type { ModelLists } from '../../features/settings/contracts/models';
import {
	type AiProvider,
	AiProviderSchema,
	OPENAI_PROVIDER,
} from '../../features/settings/contracts/provider';
import { AiGateway } from '../ai/ai-gateway';
import { toApiError } from '../generation/generation';
import { ErrorReporter } from '../error-reporter';
import { mapBodyErrors } from './invalid-input';
import { reportFailures } from './report-failures';

/** The cookie names, defined once; tests read them too. */
export const SETTINGS_COOKIE = {
	/** Either provider's key: renaming the cookie would lose every key saved before (#60). */
	key: 'tusch_openai_key',
	provider: 'tusch_ai_provider',
	textModel: 'tusch_text_model',
	imageModel: 'tusch_image_model',
} as const;

const NO_KEY = 'Save an API key in Settings first';

/** Every cookie's flags: only the server reads it, over HTTPS, for this site's own requests. */
const COOKIE_FLAGS = {
	httpOnly: true,
	secure: true,
	sameSite: 'strict',
	path: '/api',
} as const;

/** Set on a response; kept a year, as a choice the user made once. */
const setCookie = (name: string, value: string) =>
	HttpEffect.appendPreResponseHandler((_request, response) =>
		Effect.orDie(
			HttpServerResponse.setCookie(response, name, value, {
				...COOKIE_FLAGS,
				maxAge: '365 days',
			}),
		),
	);

const dropCookie = (name: string) =>
	HttpEffect.appendPreResponseHandler((_request, response) =>
		Effect.orDie(HttpServerResponse.expireCookie(response, name, COOKIE_FLAGS)),
	);

/** Whose the saved key is; a key saved before there was a choice is OpenAI's. */
export const savedProvider = (cookies: Readonly<Record<string, string>>): AiProvider =>
	Option.getOrElse(
		Schema.decodeUnknownOption(AiProviderSchema)(cookies[SETTINGS_COOKIE.provider]),
		() => OPENAI_PROVIDER,
	);

/** Both providers name their image models with "image"; every other model goes in the text list. */
const splitModels = (ids: ReadonlyArray<string>): ModelLists => ({
	text: ids.filter((id) => !id.includes('image')),
	image: ids.filter((id) => id.includes('image')),
});

export const DecodedInputLive = Layer.effect(
	DecodedInput,
	Effect.gen(function* () {
		const reported = reportFailures(yield* ErrorReporter);
		return DecodedInput.of((httpEffect) => httpEffect.pipe(mapBodyErrors, reported));
	}),
);

export const SettingsApiLive = HttpApiBuilder.group(
	TuschApi,
	'settings',
	Effect.fn(function* (handlers) {
		const gateway = yield* AiGateway;
		const models = (apiKey: string, provider: AiProvider) =>
			gateway.models(apiKey, provider).pipe(Effect.mapError(toApiError));
		return handlers
			.handle('status', ({ request: { cookies } }) =>
				Effect.succeed({
					hasKey: cookies[SETTINGS_COOKIE.key] !== undefined,
					provider: savedProvider(cookies),
					textModel: cookies[SETTINGS_COOKIE.textModel] ?? null,
					imageModel: cookies[SETTINGS_COOKIE.imageModel] ?? null,
				}),
			)
			.handle('saveKey', ({ payload: { key, provider }, request: { cookies } }) =>
				Effect.gen(function* () {
					// A rejected key fails here, before the cookie, so an earlier key stays.
					yield* models(key, provider);
					yield* setCookie(SETTINGS_COOKIE.key, key);
					yield* setCookie(SETTINGS_COOKIE.provider, provider);
					// The other provider's models are no use with this key.
					const sameProvider = provider === savedProvider(cookies);
					if (!sameProvider) {
						yield* dropCookie(SETTINGS_COOKIE.textModel);
						yield* dropCookie(SETTINGS_COOKIE.imageModel);
					}
					return {
						modelsSaved:
							sameProvider &&
							cookies[SETTINGS_COOKIE.textModel] !== undefined &&
							cookies[SETTINGS_COOKIE.imageModel] !== undefined,
					};
				}),
			)
			.handle('models', ({ request: { cookies } }) => {
				const key = cookies[SETTINGS_COOKIE.key];
				return key === undefined
					? Effect.fail(
							new ProviderAuthError({ code: API_ERROR_CODE.providerAuth, message: NO_KEY }),
						)
					: models(key, savedProvider(cookies)).pipe(Effect.map(splitModels));
			})
			.handle('saveModels', ({ payload }) =>
				Effect.gen(function* () {
					yield* setCookie(SETTINGS_COOKIE.textModel, payload.textModel);
					yield* setCookie(SETTINGS_COOKIE.imageModel, payload.imageModel);
					return payload;
				}),
			);
	}),
);
