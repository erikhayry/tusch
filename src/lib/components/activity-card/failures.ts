import type { GenerationFailureReason } from '#lib/features/comics/client/generation-failure.ts';
import { m } from '#lib/paraglide/messages.js';

/** What each failure says and what to do next (docs/rules/forms.md, "Loading and errors"). */
export const FAILURES: Record<
	GenerationFailureReason,
	{ message: () => string; next: () => string }
> = {
	notSetUp: { message: m.failedNotSetUp, next: m.failedNotSetUpNext },
	rateLimited: { message: m.errorRateLimited, next: m.failedRateLimitedNext },
	permission: { message: m.failedPermission, next: m.failedPermissionNext },
	provider: { message: m.failedProvider, next: m.failedProviderNext },
	invalidAnswer: { message: m.failedInvalidAnswer, next: m.failedInvalidAnswerNext },
	noImage: { message: m.failedNoImage, next: m.failedInvalidAnswerNext },
	noPanels: { message: m.failedNoPanels, next: m.failedNoPanelsNext },
	refused: { message: m.failedRefused, next: m.failedRefusedNext },
	invalidInput: { message: m.failedInvalidInput, next: m.failedInvalidInputNext },
	connection: { message: m.failedConnection, next: m.failedConnectionNext },
	storage: { message: m.failedStorage, next: m.failedStorageNext },
};
