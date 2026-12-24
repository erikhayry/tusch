import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Story } from 'effect/ui/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
	ChangeCharacterLook,
	ChangeCharacterLookFailure,
} from '#lib/features/comics/client/change-character-look.ts';
import { withLook } from '#lib/features/comics/client/character-commands.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { EditLookFormNoDeps, EditLookMessage, partsOf } from './edit-look';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
type Described = Comic['characters'][number] & {
	description: NonNullable<Comic['characters'][number]['description']>;
};
// The fixture's first character the AI described: a missing one fails the tests below.
const described = (comic as Comic).characters.find(
	(character): character is Described => character.description !== undefined,
) as Described;
const written = { id: 'mira', name: 'Mira', look: 'Red coat, grey bob', images: [] };
const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const make = (character: Comic['characters'][number]) =>
	Story.make(EditLookFormNoDeps, { comicId: 'comic', character }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
	);

describe('withLook', () => {
	it('REQ-697-1: an AI look takes the edited parts, keeps the rest and rewrites its summary', () => {
		const parts = { ...partsOf(described), hair: 'red hair in a braid' };
		const changed = withLook(described, { _tag: 'Described', parts });
		const before = described.description;
		assert.strictEqual(
			changed?.description?.facialFeatures.hairStyleAndColor,
			'red hair in a braid',
		);
		assert.strictEqual(
			changed?.description?.facialFeatures.faceShape,
			before.facialFeatures.faceShape,
		);
		assert.deepStrictEqual(
			changed?.description?.defaultOutfit.accessories,
			before.defaultOutfit.accessories,
		);
		assert.include(changed?.description?.masterVisualPrompt, 'red hair in a braid');
		assert.notInclude(
			changed?.description?.masterVisualPrompt,
			before.facialFeatures.hairStyleAndColor,
		);
		assert.deepStrictEqual(changed?.images, described.images);
	});

	it("REQ-697-3: a written look takes the user's words", () => {
		assert.deepStrictEqual(withLook(written, { _tag: 'Written', look: 'Green raincoat' }), {
			...written,
			look: 'Green raincoat',
		});
	});

	it('a change of the other kind is refused', () => {
		assert.isNull(withLook(described, { _tag: 'Written', look: 'Green raincoat' }));
		assert.isNull(withLook(written, { _tag: 'Described', parts: partsOf(described) }));
	});
});

describe('EditLookForm', () => {
	it.effect('REQ-697-1: opens on the look as it is, and saves the edited parts once', () =>
		Effect.gen(function* () {
			const s = yield* make(described);
			s.send(EditLookMessage.Opened());
			assert.deepStrictEqual(s.model.parts, partsOf(described));
			s.send(EditLookMessage.ChangedPart({ part: 'hair', text: '  red hair in a braid ' }))
				.send(EditLookMessage.Submitted())
				.expectExact(ChangeCharacterLook)
				.keepPending(ChangeCharacterLook)
				.send(EditLookMessage.Submitted());
			// REQ-032: while it is kept, another Save sends nothing.
			assert.strictEqual(s.pending.length, 1);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: 'comic',
				characterId: described.id,
				change: {
					_tag: 'Described',
					parts: { ...partsOf(described), hair: 'red hair in a braid' },
				},
			});
			s.resolve(ChangeCharacterLook, undefined);
			assert.isFalse(s.model.open);
			assert.isTrue(s.model.saved);
		}),
	);

	it.effect('REQ-697-4: an empty part is marked and nothing is saved', () =>
		Effect.gen(function* () {
			const s = yield* make(described);
			s.send(EditLookMessage.Opened())
				.send(EditLookMessage.ChangedPart({ part: 'hair', text: ' ' }))
				.send(EditLookMessage.Submitted())
				.expectExact();
			assert.deepStrictEqual(s.model.partErrors, ['hair']);
			s.send(EditLookMessage.ChangedPart({ part: 'hair', text: 'red' }));
			assert.deepStrictEqual(s.model.partErrors, []);
		}),
	);

	it.effect('REQ-697-3: a written look needs words, up to 500 characters', () =>
		Effect.gen(function* () {
			const s = yield* make(written);
			s.send(EditLookMessage.Opened());
			assert.strictEqual(s.model.look, written.look);
			s.send(EditLookMessage.ChangedLook({ text: 'x'.repeat(501) }))
				.send(EditLookMessage.Submitted())
				.expectExact();
			assert.strictEqual(s.model.lookError, 'tooLong');
			s.send(EditLookMessage.ChangedLook({ text: 'Green raincoat' }))
				.send(EditLookMessage.Submitted())
				.expectExact(ChangeCharacterLook);
			assert.deepStrictEqual((s.pending[0]?.command.args as { change: unknown }).change, {
				_tag: 'Written',
				look: 'Green raincoat',
			});
			s.fail(ChangeCharacterLook, new ChangeCharacterLookFailure());
			assert.isTrue(s.model.failed);
			assert.isTrue(s.model.open);
		}),
	);
});
