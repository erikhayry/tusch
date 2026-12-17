// How the app reaches generation: with the key and models saved in Settings, read from their
// HttpOnly cookies on the server, so the key never reaches the page (REQ-029). Scripts use
// `GenerationAccess` instead, with headers (REQ-71-2).
import { HttpApiMiddleware } from 'effect/http-api';
import { InvalidInputError, ProviderAuthError } from './api-error';
import type { RequestCredentials } from './generation-access';

export class SavedAccess extends HttpApiMiddleware.Service<
	SavedAccess,
	{ provides: RequestCredentials; requires: never }
>()('tusch/SavedAccess', { error: [ProviderAuthError, InvalidInputError] }) {}
