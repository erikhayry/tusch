// The generation endpoints (REQ-71): the middleware checks the request's key and models,
// and each handler runs one use case with them.
import { Effect, Layer } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { API_ERROR_CODE, ProviderAuthError } from '../../api/api-error';
import {
	GenerationAccess,
	IMAGE_MODEL_HEADER,
	RequestCredentials,
	TEXT_MODEL_HEADER,
} from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { TuschApi } from '../../api/tusch-api';
import type { AiGateway } from '../ai/ai-gateway';
import type { ServerIds } from '../ids';
import { createComic, createPanel } from '../generation/generation';
import { createCoverImage, createPanelImage } from '../generation/images';
import { ErrorReporter } from '../error-reporter';
import { invalidInput, mapBodyErrors } from './invalid-input';
import { reportFailures } from './report-failures';

const BEARER = /^Bearer\s+(\S+)$/;

const MISSING_KEY = 'Send your OpenAI key as an Authorization: Bearer <key> header';
const MISSING_MODELS = `Send your models as the ${TEXT_MODEL_HEADER} and ${IMAGE_MODEL_HEADER} headers`;
export const GenerationAccessLive = Layer.effect(
	GenerationAccess,
	Effect.gen(function* () {
		const reported = reportFailures(yield* ErrorReporter);
		return GenerationAccess.of((httpEffect) =>
			Effect.gen(function* () {
				const { headers } = yield* HttpServerRequest.HttpServerRequest;
				// Only the header: a cross-site page can't set it without a CORS preflight, and
				// a key cookie must not count (REQ-71-2).
				const apiKey = BEARER.exec(headers.authorization ?? '')?.[1];
				if (!apiKey) {
					return yield* new ProviderAuthError({
						code: API_ERROR_CODE.providerAuth,
						message: MISSING_KEY,
					});
				}
				const textModel = headers[TEXT_MODEL_HEADER.toLowerCase()]?.trim();
				const imageModel = headers[IMAGE_MODEL_HEADER.toLowerCase()]?.trim();
				if (!textModel || !imageModel) {
					return yield* invalidInput(MISSING_MODELS);
				}
				return yield* httpEffect.pipe(
					Effect.provideService(RequestCredentials, {
						apiKey,
						provider: OPENAI_PROVIDER,
						textModel,
						imageModel,
					}),
					mapBodyErrors,
					reported,
				);
			}),
		);
	}),
);

// The use cases' services come from the group's Layer, so they are resolved once,
// when the routes are built, and each handler only needs the request's credentials.
export const GenerateApiLive = HttpApiBuilder.group(
	TuschApi,
	'generate',
	Effect.fn(function* (handlers) {
		const services = yield* Effect.context<AiGateway | ServerIds>();
		const run =
			<I, A, E>(
				useCase: (
					input: I,
					credentials: typeof RequestCredentials.Service,
				) => Effect.Effect<A, E, AiGateway | ServerIds>,
			) =>
			({ payload }: { readonly payload: I }) =>
				RequestCredentials.use((credentials) =>
					useCase(payload, credentials).pipe(Effect.provideContext(services)),
				);
		return handlers.handleAll({
			comic: run(createComic),
			coverImage: run(createCoverImage),
			panel: run(createPanel),
			panelImage: run(createPanelImage),
		});
	}),
);
