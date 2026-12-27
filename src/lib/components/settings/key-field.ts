// What Settings' key form and the new-key field of a failure share: how what is typed is checked
// before it is sent, and what the field says when the key can't be saved.
import { Option, Redacted, Schema } from 'effect';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import type { SettingsFailureReason } from '#lib/features/settings/client/settings-api.ts';
import type { AiProvider } from '#lib/features/settings/contracts/provider.ts';
import { SaveKeyInputSchema } from '#lib/features/settings/contracts/save-key.ts';
import { m } from '#lib/paraglide/messages.js';

/** Redacted, so the message log, devtools and history never show what was typed. */
export const Secret = Schema.Redacted(Schema.String);
export const EMPTY_KEY = Redacted.make('');

/** What the key field says under itself: the provider's answer, or nothing typed. */
export const KeyFieldErrorSchema = Schema.Literals(['required', 'invalidKey']);

/** The typed key as it is sent, trimmed; none when nothing was typed. */
export const typedKey = (key: Redacted.Redacted<string>, provider: AiProvider) =>
	Schema.decodeUnknownOption(SaveKeyInputSchema)({ key: Redacted.value(key), provider }).pipe(
		Option.map(({ key }) => Redacted.make(key)),
	);

export const keyErrorWords = (
	error: typeof KeyFieldErrorSchema.Type | null,
	provider: AiProvider,
) => {
	if (error === null) {
		return null;
	}
	return error === 'required' ? m.byokRequired() : m.invalidKey(named(provider));
};

/** A key check that failed for another reason than the key: why, and what to do next (REQ-447-1). */
export const KEY_FAILURES: Record<
	Exclude<SettingsFailureReason, 'invalidKey'>,
	Record<'message' | 'next', (inputs: ReturnType<typeof named>) => string>
> = {
	rateLimited: { message: m.errorRateLimited, next: m.failedRateLimitedNext },
	permission: { message: m.failedPermission, next: m.failedPermissionNext },
	provider: { message: m.failedProvider, next: m.failedProviderNext },
	connection: { message: m.failedConnection, next: m.failedConnectionNext },
};

export const KEY_PLACEHOLDERS: Record<AiProvider, () => string> = {
	openai: m.keyPlaceholder,
	google: m.keyPlaceholderGoogle,
};

/** A key field is never shown, remembered or spell-checked by the browser. */
export const keyInputAttrs = (provider: AiProvider) => ({
	type: 'password',
	autocomplete: 'off',
	spellcheck: 'false',
	placeholder: KEY_PLACEHOLDERS[provider](),
});
