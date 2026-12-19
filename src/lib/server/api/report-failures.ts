import { Effect, Schema } from 'effect';
import {
	AiNoImageError,
	AiNoPanelsError,
	InvalidAiResponseError,
	ProviderError,
} from '../../api/api-error';
import type { ErrorReporter } from '../error-reporter';

/**
 * The failures worth a report: the provider answered badly or failed (REQ-185-3). A
 * rejected key, a missing permission, a rate limit or invalid input is the user's to fix,
 * and is not reported.
 */
const isUnexpected = Schema.is(
	Schema.Union([InvalidAiResponseError, AiNoImageError, AiNoPanelsError, ProviderError]),
);

/** A defect's message may hold anything, even AI output, so only its name is sent. */
const UNEXPECTED_DEFECT = 'Unexpected server failure';

/** Reports a handler's unexpected failures and defects, then lets them through unchanged. */
export const reportFailures =
	(reporter: ErrorReporter['Service']) =>
	<A, E, R>(effect: Effect.Effect<A, E, R>) =>
		effect.pipe(
			Effect.tapError((error) =>
				isUnexpected(error)
					? reporter.report({ kind: error.code, message: error.message })
					: Effect.void,
			),
			Effect.tapDefect((defect) =>
				reporter.report({
					kind: defect instanceof Error ? defect.name : 'Defect',
					message: UNEXPECTED_DEFECT,
				}),
			),
		);
