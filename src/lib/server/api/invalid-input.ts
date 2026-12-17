// A body that doesn't decode becomes `invalid_input` with its field errors, for every
// endpoint that takes one. The middleware that applies it wraps the endpoint's decoding.
import { Effect, SchemaIssue } from 'effect';
import { HttpApiError } from 'effect/http-api';
import { API_ERROR_CODE, InvalidInputError } from '../../api/api-error';

const INVALID_BODY = 'Some values are invalid. Check the field errors and try again.';

const formatIssues = SchemaIssue.makeFormatterStandardSchemaV1();

/** The messages for each top-level field; '' holds what applies to the whole body. */
function fieldErrors(error: HttpApiError.HttpApiSchemaError): Record<string, string[]> {
	const errors: Record<string, string[]> = {};
	for (const { path, message } of formatIssues(error.cause.issue).issues) {
		const [first] = path ?? [];
		const field = String(typeof first === 'object' && first !== null ? first.key : (first ?? ''));
		errors[field] = [...(errors[field] ?? []), message];
	}
	return errors;
}

export const invalidInput = (message: string, errors?: Record<string, string[]>) =>
	new InvalidInputError({
		code: API_ERROR_CODE.invalidInput,
		message,
		...(errors && { fieldErrors: errors }),
	});

/** Turns the endpoint's decode failure into `invalid_input`; other errors pass through. */
export const mapBodyErrors = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
	effect.pipe(
		Effect.catchIf(
			(error) => HttpApiError.HttpApiSchemaError.is(error),
			(error) =>
				Effect.fail(
					invalidInput(
						INVALID_BODY,
						fieldErrors(error as unknown as HttpApiError.HttpApiSchemaError),
					),
				),
		),
	);
