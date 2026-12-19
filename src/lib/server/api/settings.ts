// Settings: the key and the models, each in an HttpOnly cookie on `/api`, so scripts in the
// page never read them and only the API gets them (REQ-028, REQ-029, REQ-030).
import { Effect, Layer } from 'effect';
import { HttpEffect, HttpServerResponse } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { API_ERROR_CODE, ProviderAuthError } from '../../api/api-error';
import { OPENAI_PROVIDER } from '../../api/generation-access';
import { DecodedInput } from '../../api/decoded-input';
import { TuschApi } from '../../api/tusch-api';
import type { ModelLists } from '../../features/settings/contracts/models';
import { AiGateway } from '../ai/ai-gateway';
import { toApiError } from '../generation/generation';
import { ErrorReporter } from '../error-reporter';
import { mapBodyErrors } from './invalid-input';
import { reportFailures } from './report-failures';

/** The cookie names, defined once; tests read them too. */
export const SETTINGS_COOKIE = {
	key: 'tusch_openai_key',
	textModel: 'tusch_text_model',
	imageModel: 'tusch_image_model',
} as const;

const NO_KEY = 'Save an OpenAI key in Settings first';

/** Set on a response; kept a year, as a choice the user made once. */
const setCookie = (name: string, value: string) =>
	HttpEffect.appendPreResponseHandler((_request, response) =>
		Effect.orDie(
			HttpServerResponse.setCookie(response, name, value, {
				httpOnly: true,
				secure: true,
				sameSite: 'strict',
				path: '/api',
				maxAge: '365 days',
			}),
		),
	);

/** OpenAI names its image models with "image"; every other model goes in the text list. */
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
		// Settings holds OpenAI keys only; a Google key is checked once Google is a choice (#60).
		const models = (apiKey: string) =>
			gateway.models(apiKey, OPENAI_PROVIDER).pipe(Effect.mapError(toApiError));
		return handlers
			.handle('status', ({ request: { cookies } }) =>
				Effect.succeed({
					hasKey: cookies[SETTINGS_COOKIE.key] !== undefined,
					textModel: cookies[SETTINGS_COOKIE.textModel] ?? null,
					imageModel: cookies[SETTINGS_COOKIE.imageModel] ?? null,
				}),
			)
			.handle('saveKey', ({ payload: { key }, request: { cookies } }) =>
				Effect.gen(function* () {
					// A rejected key fails here, before the cookie, so an earlier key stays.
					yield* models(key);
					yield* setCookie(SETTINGS_COOKIE.key, key);
					return {
						modelsSaved:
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
					: models(key).pipe(Effect.map(splitModels));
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
