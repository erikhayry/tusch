// The settings endpoints' input check: a body that doesn't decode is `invalid_input` with
// its field errors, as for the generation endpoints, instead of HttpApi's own body.
import { HttpApiMiddleware } from 'effect/http-api';
import { InvalidInputError } from './api-error';

export class DecodedInput extends HttpApiMiddleware.Service<DecodedInput>()('tusch/DecodedInput', {
	error: [InvalidInputError],
}) {}
