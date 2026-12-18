// Reports unexpected failures to Sentry from the Vercel Function (REQ-185-3), only where
// the DSN is set (docs/rules/workflow.md, "Error monitoring (Sentry)").
import * as Sentry from '@sentry/node';
import { Config, Context, Effect, Layer, Option } from 'effect';
import {
	SENTRY_DATA_COLLECTION,
	SENTRY_DSN_VARIABLE,
	scrubEvent,
} from '#lib/monitoring/sentry-options.ts';

/** A failure as it is reported: its kind and its message, and nothing of the request. */
export type ErrorReport = { readonly kind: string; readonly message: string };

export class ErrorReporter extends Context.Service<
	ErrorReporter,
	{ readonly report: (report: ErrorReport) => Effect.Effect<void> }
>()('tusch/ErrorReporter') {}

/** Sends nothing: local dev, CI, E2E and tests have no DSN. */
export const SilentReporter = Layer.succeed(ErrorReporter, { report: () => Effect.void });

// A serverless instance may be frozen once it has answered, so each report is sent before
// the answer goes out; failures are rare, and this caps the wait.
const FLUSH_TIMEOUT_MS = 2000;

const sentryReporter = (dsn: string) =>
	Layer.sync(ErrorReporter, () => {
		Sentry.init({
			dsn,
			dataCollection: SENTRY_DATA_COLLECTION,
			beforeSend: scrubEvent,
		});
		return {
			// A fresh error with only the kind and the message: no request, prompt, AI output
			// or key can ride along with it.
			report: ({ kind, message }) =>
				Effect.promise(async () => {
					const error = new Error(message);
					error.name = kind;
					Sentry.captureException(error);
					await Sentry.flush(FLUSH_TIMEOUT_MS);
				}),
		};
	});

export const ErrorReporterLive = Layer.unwrap(
	Effect.map(Config.option(Config.String(SENTRY_DSN_VARIABLE)), (dsn) =>
		Option.match(
			Option.filter(dsn, (value) => value.trim() !== ''),
			{
				onNone: () => SilentReporter,
				onSome: sentryReporter,
			},
		),
	),
);
