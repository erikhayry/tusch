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
	CreatePanelImageInputSchema,
	CreatePanelImageResultSchema,
} from '../features/panels/contracts/create-panel-image';
import {
	CreatePanelInputSchema,
	CreatePanelResultSchema,
} from '../features/panels/contracts/create-panel';
import { SettingsStatusSchema } from '../features/settings/contracts/settings-status';
import { GenerationErrors } from './api-error';
import { GenerationAccess } from './generation-access';

class SettingsApi extends HttpApiGroup.make('settings')
	.add(HttpApiEndpoint.get('status', '/status', { success: SettingsStatusSchema }))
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

// The one API both sides use: the server implements it and the client is derived
// from it, so both decode with the same schemas.
export class TuschApi extends HttpApi.make('tusch').add(SettingsApi).add(GenerateApi) {}
