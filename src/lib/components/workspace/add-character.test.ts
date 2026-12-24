import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Story } from 'effect/ui/testing';
import { AddCharacter } from '#lib/features/comics/client/add-character.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { AddCharacterFormNoDeps, AddCharacterMessage, characterErrors } from './add-character';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const make = () =>
	Story.make(AddCharacterFormNoDeps, { comicId: 'comic' }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
	);

describe('AddCharacterForm', () => {
	it('REQ-494-5: marks a missing name and look, and a look over 500 characters', () => {
		assert.deepStrictEqual(characterErrors(' ', ''), { name: true, look: 'missing' });
		assert.deepStrictEqual(characterErrors('Mira', 'x'.repeat(501)), {
			name: false,
			look: 'tooLong',
		});
		assert.deepStrictEqual(characterErrors('Mira', 'Red coat'), { name: false, look: null });
	});

	it.effect('REQ-494-4, REQ-494-5: adds nothing until both fields are filled', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(AddCharacterMessage.Opened())
				.send(AddCharacterMessage.ChangedName({ text: 'Mira' }))
				.send(AddCharacterMessage.Submitted())
				.expectExact();
			assert.deepStrictEqual(s.model.errors, { name: false, look: 'missing' });
			s.send(AddCharacterMessage.ChangedLook({ text: ' Red coat ' }))
				.send(AddCharacterMessage.Submitted())
				.expectExact(AddCharacter);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: 'comic',
				character: { name: 'Mira', look: 'Red coat' },
			});
			// REQ-032: one character for one press.
			s.keepPending(AddCharacter).send(AddCharacterMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(AddCharacter, 'mira');
			assert.isFalse(s.model.open);
		}),
	);

	it.effect('REQ-494-6: a cancelled character is gone when the dialog opens again', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(AddCharacterMessage.Opened())
				.send(AddCharacterMessage.ChangedName({ text: 'Mira' }))
				.send(AddCharacterMessage.Closed())
				.send(AddCharacterMessage.Opened());
			assert.strictEqual(s.model.name, '');
			assert.isTrue(s.model.open);
		}),
	);
});
