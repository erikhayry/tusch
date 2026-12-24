import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Story } from 'effect/ui/testing';
import {
	InstructionsStorageError,
	SaveGlobalInstructions,
} from '#lib/features/settings/client/preferences.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { GlobalInstructionsMessage, GlobalInstructionsNoDeps } from './global-instructions';

const instructions = (saved: string) =>
	Story.make(GlobalInstructionsNoDeps, {}).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, { locale: 'en', theme: 'system', provider: 'openai', ai: true })
				.loaded('saved', saved),
		),
	);

const typed = (text: string) => GlobalInstructionsMessage.ChangedInstructions({ text });

describe('GlobalInstructions', () => {
	it.effect('refuses more than 1000 characters without saving (REQ-052, REQ-300-2)', () =>
		Effect.gen(function* () {
			const s = yield* instructions('A');
			s.send(typed('x'.repeat(1001)))
				.send(GlobalInstructionsMessage.SubmittedInstructions())
				.expectNone();
			assert.strictEqual(s.model.notice, 'tooLong');
		}),
	);

	it.effect('saves 1000 characters, once however often it is submitted (REQ-050)', () =>
		Effect.gen(function* () {
			const s = yield* instructions('');
			const text = 'x'.repeat(1000);
			s.send(typed(text))
				.send(GlobalInstructionsMessage.SubmittedInstructions())
				.expectExact(SaveGlobalInstructions);
			assert.deepStrictEqual(s.pending[0]?.command.args, { text });
			s.keepPending(SaveGlobalInstructions).send(GlobalInstructionsMessage.SubmittedInstructions());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SaveGlobalInstructions, undefined);
			// The field shows the saved text from now on.
			assert.deepStrictEqual([s.model.notice, s.model.text], ['saved', null]);
		}),
	);

	it.effect(
		'saves the saved text unchanged when nothing was typed, and an empty field clears it',
		() =>
			Effect.gen(function* () {
				const s = yield* instructions('Keep it short');
				s.send(GlobalInstructionsMessage.SubmittedInstructions()).expectExact(
					SaveGlobalInstructions,
				);
				assert.deepStrictEqual(s.pending[0]?.command.args, { text: 'Keep it short' });
				s.resolve(SaveGlobalInstructions, undefined);
				s.send(typed(''))
					.send(GlobalInstructionsMessage.SubmittedInstructions())
					.expectExact(SaveGlobalInstructions);
				assert.deepStrictEqual(s.pending[0]?.command.args, { text: '' });
				s.resolve(SaveGlobalInstructions, undefined);
			}),
	);

	it.effect('says so when the browser keeps nothing, and keeps the typed text', () =>
		Effect.gen(function* () {
			const s = yield* instructions('');
			s.send(typed('Keep it short'))
				.send(GlobalInstructionsMessage.SubmittedInstructions())
				.expectExact(SaveGlobalInstructions);
			s.fail(SaveGlobalInstructions, new InstructionsStorageError());
			assert.deepStrictEqual([s.model.notice, s.model.text], ['unsaved', 'Keep it short']);
		}),
	);
});
