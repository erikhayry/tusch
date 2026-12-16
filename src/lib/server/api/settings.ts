import { Effect } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { TuschApi } from '../../api/tusch-api';

// Set by `POST /api/settings/key` (from #632), HttpOnly, so only the server reads it.
const API_KEY_COOKIE = 'tusch_openai_key';

export const SettingsApiLive = HttpApiBuilder.group(TuschApi, 'settings', (handlers) =>
	Effect.succeed(
		handlers.handle('status', ({ request }) =>
			Effect.succeed({ hasKey: request.cookies[API_KEY_COOKIE] !== undefined }),
		),
	),
);
