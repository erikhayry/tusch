import { HttpApi, HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import {
	CreateComicInputSchema,
	CreateComicResultSchema,
} from '../features/comics/contracts/create-comic';
import {
	CreateCoverImageInputSchema,
	CreateCoverImageResultSchema,
} from '../features/comics/contracts/create-cover-image';
import {
	GenerateStyleInputSchema,
	GenerateStyleResultSchema,
} from '../features/comics/contracts/generate-style';
import {
	FixCharacterCropInputSchema,
	FixCharacterCropResultSchema,
} from '../features/panels/contracts/fix-character-crop';
import {
	CreatePanelImageInputSchema,
	CreatePanelImageResultSchema,
} from '../features/panels/contracts/create-panel-image';
import {
	TextSuggestionsInputSchema,
	TextSuggestionsResultSchema,
} from '../features/panels/contracts/text-suggestions';
import {
	StoryCheckInputSchema,
	StoryCheckResultSchema,
} from '../features/comics/contracts/story-check';
import {
	MorePanelsInputSchema,
	MorePanelsResultSchema,
} from '../features/comics/contracts/more-panels';
import { StoryOutlineResultSchema } from '../features/comics/contracts/story-outline';
import { StoryQuestionsResultSchema } from '../features/comics/contracts/story-questions';
import {
	PanelQuestionsInputSchema,
	PanelQuestionsResultSchema,
} from '../features/panels/contracts/panel-questions';
import {
	PanelReviewInputSchema,
	PanelReviewResultSchema,
} from '../features/panels/contracts/panel-review';
import {
	CreatePanelInputSchema,
	CreatePanelResultSchema,
} from '../features/panels/contracts/create-panel';
import {
	UploadPhotoInputSchema,
	UploadPhotoResultSchema,
} from '../features/panels/contracts/upload-photo';
import { ModelListsSchema, SaveModelsInputSchema } from '../features/settings/contracts/models';
import { SaveKeyInputSchema, SaveKeyResultSchema } from '../features/settings/contracts/save-key';
import { SettingsStatusSchema } from '../features/settings/contracts/settings-status';
import { GenerationErrors, KeyCheckErrors } from './api-error';
import { DecodedInput } from './decoded-input';
import { GenerationAccess } from './generation-access';
import { SavedAccess } from './saved-access';

/**
 * The key and the models, kept in HttpOnly cookies on `/api` (REQ-028, REQ-029, REQ-030).
 * Only Settings calls these; the key itself is never in a response.
 */
class SettingsApi extends HttpApiGroup.make('settings')
	.add(
		HttpApiEndpoint.get('status', '/status', { success: SettingsStatusSchema }),
		HttpApiEndpoint.post('saveKey', '/key', {
			payload: SaveKeyInputSchema,
			success: SaveKeyResultSchema,
			error: KeyCheckErrors,
		}),
		HttpApiEndpoint.get('models', '/models', { success: ModelListsSchema, error: KeyCheckErrors }),
		HttpApiEndpoint.post('saveModels', '/models', {
			payload: SaveModelsInputSchema,
			success: SaveModelsInputSchema,
		}),
	)
	.middleware(DecodedInput)
	.prefix('/api/settings') {}

/** One generation step per endpoint, stateless, for scripts (REQ-71-1). */
class GenerateApi extends HttpApiGroup.make('generate')
	.add(
		HttpApiEndpoint.post('comic', '/comic', {
			payload: CreateComicInputSchema,
			success: CreateComicResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('coverImage', '/cover-image', {
			payload: CreateCoverImageInputSchema,
			success: CreateCoverImageResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('panel', '/panel', {
			payload: CreatePanelInputSchema,
			success: CreatePanelResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('panelImage', '/panel-image', {
			payload: CreatePanelImageInputSchema,
			success: CreatePanelImageResultSchema,
			error: GenerationErrors,
		}),
	)
	.middleware(GenerationAccess)
	.prefix('/api/generate') {}

/**
 * The comics the app makes, with the key and models saved in Settings (REQ-029). The same
 * use cases as the generation endpoints, which scripts call with headers instead.
 */
class ComicsApi extends HttpApiGroup.make('comics')
	.add(
		HttpApiEndpoint.post('create', '/', {
			payload: CreateComicInputSchema,
			success: CreateComicResultSchema,
			error: GenerationErrors,
		}),
		// The next panels of a comic too long for one request (#1074).
		HttpApiEndpoint.post('morePanels', '/more-panels', {
			payload: MorePanelsInputSchema,
			success: MorePanelsResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('panel', '/panel', {
			payload: CreatePanelInputSchema,
			success: CreatePanelResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('panelImage', '/panel-image', {
			payload: CreatePanelImageInputSchema,
			success: CreatePanelImageResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('coverImage', '/cover-image', {
			payload: CreateCoverImageInputSchema,
			success: CreateCoverImageResultSchema,
			error: GenerationErrors,
		}),
		// What the AI asks before it writes a comic (#884): the request the comic is made with.
		HttpApiEndpoint.post('storyQuestions', '/story-questions', {
			payload: CreateComicInputSchema,
			success: StoryQuestionsResultSchema,
			error: GenerationErrors,
		}),
		// The outline the AI proposes before it writes a comic (#885), from the same request.
		HttpApiEndpoint.post('storyOutline', '/story-outline', {
			payload: CreateComicInputSchema,
			success: StoryOutlineResultSchema,
			error: GenerationErrors,
		}),
		// What the AI says of a comic's story once it is written (#886).
		HttpApiEndpoint.post('storyCheck', '/story-check', {
			payload: StoryCheckInputSchema,
			success: StoryCheckResultSchema,
			error: GenerationErrors,
		}),
		// Other ways to say a caption, a line or a scene (#887).
		HttpApiEndpoint.post('textSuggestions', '/text-suggestions', {
			payload: TextSuggestionsInputSchema,
			success: TextSuggestionsResultSchema,
			error: GenerationErrors,
		}),
		// What the AI asks before it draws a panel (#880).
		HttpApiEndpoint.post('panelQuestions', '/panel-questions', {
			payload: PanelQuestionsInputSchema,
			success: PanelQuestionsResultSchema,
			error: GenerationErrors,
		}),
		// What the AI says of the image it drew (#881).
		HttpApiEndpoint.post('panelReview', '/panel-review', {
			payload: PanelReviewInputSchema,
			success: PanelReviewResultSchema,
			error: GenerationErrors,
		}),
		HttpApiEndpoint.post('cropFix', '/crop-fix', {
			payload: FixCharacterCropInputSchema,
			success: FixCharacterCropResultSchema,
			error: GenerationErrors,
		}),
		// A custom style from a few words, for the composer's Custom card.
		HttpApiEndpoint.post('style', '/style', {
			payload: GenerateStyleInputSchema,
			success: GenerateStyleResultSchema,
			error: GenerationErrors,
		}),
		// A photo for a panel image, stored at the provider before the image request uses it.
		HttpApiEndpoint.post('photo', '/photo', {
			payload: UploadPhotoInputSchema,
			success: UploadPhotoResultSchema,
			error: GenerationErrors,
		}),
	)
	.middleware(SavedAccess)
	.prefix('/api/comics') {}

// The one API both sides use: the server implements it and the client is derived
// from it, so both decode with the same schemas.
export class TuschApi extends HttpApi.make('tusch')
	.add(SettingsApi)
	.add(GenerateApi)
	.add(ComicsApi) {}
