// The app's own generation endpoints: the key and models come from the cookies Settings
// saved, never from the page (REQ-029), and each handler runs the same use case a script's
// endpoint does.
import { Effect, Layer } from 'effect';
import { HttpServerRequest } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { API_ERROR_CODE, ProviderAuthError } from '../../api/api-error';
import { RequestCredentials } from '../../api/generation-access';
import { SavedAccess } from '../../api/saved-access';
import { TuschApi } from '../../api/tusch-api';
import type { AiGateway } from '../ai/ai-gateway';
import { askPanelQuestions, reviewPanelImage } from '../generation/panel-checks';
import { askStoryQuestions, checkStory, suggestTexts, outlineStory } from '../generation/story';
import { createComic, createPanel, generateStyle } from '../generation/generation';
import { writeMorePanels } from '../generation/more-panels';
import { createCoverImage, createPanelImage, uploadPhoto } from '../generation/images';
import { fixCharacterCrop } from '../generation/crops';
import type { ServerIds } from '../ids';
import { ErrorReporter } from '../error-reporter';
import { mapBodyErrors } from './invalid-input';
import { reportFailures } from './report-failures';
import { savedProvider, SETTINGS_COOKIE } from './settings';

const NOT_SET_UP = 'Save an API key and choose your models in Settings first';

export const SavedAccessLive = Layer.effect(
	SavedAccess,
	Effect.gen(function* () {
		const reported = reportFailures(yield* ErrorReporter);
		return SavedAccess.of((httpEffect) =>
			Effect.gen(function* () {
				const { cookies } = yield* HttpServerRequest.HttpServerRequest;
				const apiKey = cookies[SETTINGS_COOKIE.key];
				const textModel = cookies[SETTINGS_COOKIE.textModel];
				const imageModel = cookies[SETTINGS_COOKIE.imageModel];
				if (!apiKey || !textModel || !imageModel) {
					return yield* new ProviderAuthError({
						code: API_ERROR_CODE.providerAuth,
						message: NOT_SET_UP,
					});
				}
				return yield* httpEffect.pipe(
					Effect.provideService(RequestCredentials, {
						apiKey,
						provider: savedProvider(cookies),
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

export const ComicsApiLive = HttpApiBuilder.group(
	TuschApi,
	'comics',
	Effect.fn(function* (handlers) {
		const services = yield* Effect.context<AiGateway | ServerIds>();
		return handlers
			.handle('create', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					createComic(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('morePanels', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					writeMorePanels(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('panel', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					createPanel(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('panelImage', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					createPanelImage(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('storyQuestions', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					askStoryQuestions(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('storyOutline', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					outlineStory(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('storyCheck', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					checkStory(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('textSuggestions', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					suggestTexts(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('panelQuestions', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					askPanelQuestions(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('panelReview', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					reviewPanelImage(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('coverImage', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					createCoverImage(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('cropFix', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					fixCharacterCrop(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('photo', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					uploadPhoto(payload, credentials).pipe(Effect.provideContext(services)),
				),
			)
			.handle('style', ({ payload }) =>
				RequestCredentials.use((credentials) =>
					generateStyle(payload, credentials).pipe(Effect.provideContext(services)),
				),
			);
	}),
);
