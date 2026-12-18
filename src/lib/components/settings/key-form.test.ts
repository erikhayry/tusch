import { assert, describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { SaveKey, SettingsFailure } from '#lib/features/settings/client/settings-api.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { KeyFormEvents, KeyFormMessage, KeyFormNoDeps } from './key-form';

const typed = (key: string) => KeyFormMessage.ChangedKey({ key: Redacted.make(key) });
const english = { locale: 'en', theme: 'system' } as const;
const keyForm = () =>
	Story.make(KeyFormNoDeps, { autofocus: false }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
	);

describe('KeyForm', () => {
	it.effect('sends no request for an empty key, and says so under the field (REQ-449-5)', () =>
		Effect.gen(function* () {
			const s = yield* keyForm();
			s.send(typed('   ')).send(KeyFormMessage.SubmittedKey()).expectNone();
			assert.strictEqual(s.model.keyFieldError, 'required');
			assert.isFalse(s.model.checking);
		}),
	);

	it.effect('checks a key once, however often it is submitted (REQ-028)', () =>
		Effect.gen(function* () {
			const s = yield* keyForm();
			s.send(typed(' sk-new ')).send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
			// Two Redacted values compare equal whatever they hold, so compare what it holds.
			const args = s.pending[0]?.command.args as { key: Redacted.Redacted<string> } | undefined;
			assert.strictEqual(args && Redacted.value(args.key), 'sk-new');
			// A second submit while it runs starts nothing: the first is still the only one.
			s.keepPending(SaveKey).send(KeyFormMessage.SubmittedKey());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SaveKey, { modelsSaved: false }).emitted(
				KeyFormEvents.Saved({ modelsSaved: false }),
			);
			assert.isTrue(s.model.keySaved);
			// The page holds the typed key no longer once it is saved.
			assert.strictEqual(Redacted.value(s.model.key), '');
		}),
	);

	it.effect('tells its owner whether models are saved, so it can ask for them (REQ-480)', () =>
		Effect.gen(function* () {
			for (const modelsSaved of [false, true]) {
				const s = yield* keyForm();
				s.send(typed('sk-new')).send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
				s.resolve(SaveKey, { modelsSaved }).emitted(KeyFormEvents.Saved({ modelsSaved }));
			}
		}),
	);

	it.effect(
		'shows a rejected key under the field and any other failure in the card (REQ-447-1)',
		() =>
			Effect.gen(function* () {
				const s = yield* keyForm();
				s.send(typed('sk-invalid')).send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
				s.fail(SaveKey, new SettingsFailure({ reason: 'invalidKey' }));
				assert.deepStrictEqual([s.model.keyFieldError, s.model.keyFailure], ['invalidKey', null]);
				s.send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
				s.fail(SaveKey, new SettingsFailure({ reason: 'rateLimited' }));
				assert.deepStrictEqual([s.model.keyFieldError, s.model.keyFailure], [null, 'rateLimited']);
			}),
	);

	it.effect('Close keeps the typed key and gives focus back to "Save key" (REQ-449-4)', () =>
		Effect.gen(function* () {
			const s = yield* keyForm();
			s.send(typed('sk-new-key')).send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
			s.fail(SaveKey, new SettingsFailure({ reason: 'provider' }))
				.send(KeyFormMessage.ClosedKeyFailure())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.keyFailure);
			assert.strictEqual(Redacted.value(s.model.key), 'sk-new-key');
		}),
	);

	it.effect('stops checking a key on Cancel', () =>
		Effect.gen(function* () {
			const s = yield* keyForm();
			s.send(typed('sk-new')).send(KeyFormMessage.SubmittedKey()).expectExact(SaveKey);
			s.keepPending(SaveKey)
				.send(KeyFormMessage.CancelledKeyCheck())
				// Focus goes back to "Save key" as the card goes (REQ-449-4).
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.checking);
		}),
	);
});
