// Reports the browser's uncaught errors and unhandled rejections to Sentry (docs/rules/
// workflow.md, "Error monitoring (Sentry)"). The DSN is set only in Vercel production, so
// local dev, CI and E2E builds load nothing.
import { SENTRY_DATA_COLLECTION, scrubEvent } from '#lib/monitoring/sentry-options.ts';

/**
 * Loads the SDK on its own, after the app, so a production visit doesn't wait for it and
 * a build without a DSN never fetches it.
 */
export function startMonitoring(dsn: string | undefined) {
	if (!dsn) {
		return;
	}
	import('@sentry/browser')
		.then((Sentry) =>
			Sentry.init({
				dsn,
				dataCollection: SENTRY_DATA_COLLECTION,
				beforeSend: scrubEvent,
				// Breadcrumbs could hold what the page logged or typed; an error is enough.
				maxBreadcrumbs: 0,
			}),
		)
		.catch(() => {
			// Without Sentry the app works the same; only its errors go unreported.
		});
}
