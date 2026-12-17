import { HttpRouter, HttpServerResponse } from 'effect/http';
import type { ApiErrorSchema } from '../../api/api-error';

const NOT_FOUND: typeof ApiErrorSchema.Type = {
	code: 'not_found',
	message: 'No endpoint has this method and path.',
};

/**
 * Any method on any path under /api that no endpoint has (REQ-033). The router tries
 * the endpoints' own routes first, and without this it answers with an empty 404.
 */
export const NotFoundLive = HttpRouter.add(
	'*',
	'/api/*',
	HttpServerResponse.jsonUnsafe(NOT_FOUND, { status: 404 }),
);
