import type { GenerationFailureReason } from '#lib/features/comics/client/generation-failure.ts';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import type { AiProvider } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';

const FAILURES: Record<
	GenerationFailureReason,
	Record<'message' | 'next', (inputs: { provider: string }) => string>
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

/** What a failure says and what to do next (docs/rules/forms.md, "Loading and errors"). */
export const failureWords = (reason: GenerationFailureReason, provider: AiProvider) => ({
	message: FAILURES[reason].message(named(provider)),
	nextStep: FAILURES[reason].next(named(provider)),
	// A key that wasn't accepted is put right where the failure shows (#1056).
	...(reason === 'notSetUp' ? { newKey: provider } : {}),
});
