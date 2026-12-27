import { assert, describe, it } from '@effect/vitest';
import { Effect, Redacted } from 'effect';
import type { Command } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Story } from 'effect/ui/testing';
import { m } from '#lib/paraglide/messages.js';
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
					Command.Definition.Args<typeof SaveKey> | undefined;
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

	it.effect('asks its owner for models, where it has a dialog for them (REQ-1056-6)', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(NewKeyNoDeps, newKeyProps('google', true));
			s.send(typed('AIza-new')).send(NewKeyMessage.SubmittedKey());
			s.resolve(SaveKey, { modelsSaved: false }).emitted(NewKeyEvents.NeededModels()).expectNone();
			assert.isFalse(s.model.needsModels);
		}),
	);

	it.effect('marks the field invalid for a refused key only, not a rate limit', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(NewKeyNoDeps, newKeyProps('openai'));
			const field = HtmlLocator.label(m.newKeyLabel({ provider: m.providerOpenAi() }));
			const submitted = () =>
				scene.click(HtmlLocator.role('button', { name: m.saveKeyAndRetry() }));
			scene.type(field, 'sk-new');
			submitted()
				.fail(SaveKey, new SettingsFailure({ reason: 'rateLimited' }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(field)
				.toHaveAttribute('aria-invalid', false)
				.expect(HtmlLocator.role('alert'))
				.toHaveText(/limit/i);
			submitted()
				.fail(SaveKey, new SettingsFailure({ reason: 'invalidKey' }))
				.resolve(HtmlCommand.Focus, { found: true })
				.expect(field)
				.toHaveAttribute('aria-invalid', 'true');
		}),
	);
});
