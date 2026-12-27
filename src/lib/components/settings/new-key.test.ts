import { assert, describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { SaveKey, SettingsFailure } from '#lib/features/settings/client/settings-api.ts';
import { NewKeyEvents, NewKeyMessage, NewKeyNoDeps, newKeyProps } from './new-key';

const typed = (key: string) => NewKeyMessage.ChangedKey({ key: Redacted.make(key) });

const submit = (key: string) =>
	Effect.map(Story.make(NewKeyNoDeps, newKeyProps('google')), (s) => {
		s.send(typed(key)).send(NewKeyMessage.SubmittedKey());
		return s;
	});

describe('NewKey', () => {
	it.effect('sends no request for no key, and focuses the field (REQ-1056-3)', () =>
		Effect.gen(function* () {
			const s = yield* submit('   ');
			s.expectExact(HtmlCommand.Focus).resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.error, 'required');
			assert.isFalse(s.model.checking);
		}),
	);

	it.effect(
		'saves the trimmed key once, for the failure provider, then tells it (REQ-1056-2)',
		() =>
			Effect.gen(function* () {
				const s = yield* submit(' AIza-new ');
				s.expectExact(SaveKey);
				const args = s.pending[0]?.command.args as
					{ key: Redacted.Redacted<string>; provider: string } | undefined;
				assert.deepStrictEqual(args && [Redacted.value(args.key), args.provider], [
					'AIza-new',
					'google',
				]);
				s.keepPending(SaveKey).send(NewKeyMessage.SubmittedKey());
				assert.strictEqual(s.pending.length, 1);
				s.resolve(SaveKey, { modelsSaved: true }).emitted(NewKeyEvents.Saved());
				// The page holds the typed key no longer once it is saved.
				assert.strictEqual(Redacted.value(s.model.key), '');
			}),
	);

	it.effect('asks for models instead of trying again when none are chosen (REQ-1056-6)', () =>
		Effect.gen(function* () {
			const s = yield* submit('AIza-new');
			s.resolve(SaveKey, { modelsSaved: false })
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isTrue(s.model.needsModels);
			assert.strictEqual(Redacted.value(s.model.key), '');
		}),
	);

	it.effect('keeps a key that could not be saved, and says why under it (REQ-1056-3)', () =>
		Effect.gen(function* () {
			const s = yield* submit('AIza-new');
			s.fail(SaveKey, new SettingsFailure({ reason: 'invalidKey' })).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.deepStrictEqual([s.model.error, s.model.failure], ['invalidKey', null]);
			s.send(NewKeyMessage.SubmittedKey());
			s.fail(SaveKey, new SettingsFailure({ reason: 'rateLimited' })).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.deepStrictEqual([s.model.error, s.model.failure], [null, 'rateLimited']);
			assert.strictEqual(Redacted.value(s.model.key), 'AIza-new');
		}),
	);
});
