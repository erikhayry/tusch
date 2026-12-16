import { HttpApi, HttpApiEndpoint, HttpApiGroup } from 'effect/http-api';
import { SettingsStatusSchema } from '../features/settings/contracts/settings-status';

class SettingsApi extends HttpApiGroup.make('settings')
	.add(HttpApiEndpoint.get('status', '/status', { success: SettingsStatusSchema }))
	.prefix('/api/settings') {}

// The one API both sides use: the server implements it and the client is derived
// from it, so both decode with the same schemas.
export class TuschApi extends HttpApi.make('tusch').add(SettingsApi) {}
