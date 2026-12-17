import { Schema } from 'effect';

/**
 * The codes the API answers a failure with, as `{ code, message }`. The client shows a
 * translated message for the code; `message` is only for whoever reads the raw answer.
 * #629 adds the generation errors.
 */
const ApiErrorCodeSchema = Schema.Literals(['not_found']);

export const ApiErrorSchema = Schema.Struct({
	code: ApiErrorCodeSchema,
	message: Schema.String,
});
