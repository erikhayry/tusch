import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { CreateKidsComic } from '#lib/features/comics/client/create-kids-comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { KidsComposerMessage, kidsErrors } from './kids-composer/model';
import { KidsComposerNoDeps } from './kids-composer';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;

const composer = () =>
	Story.make(KidsComposerNoDeps, {}).pipe(Effect.map((s) => s.shared(PreferencesNoDeps, english)));

describe('KidsComposer', () => {
	it('marks a missing title, name and look, and a look over 500 characters', () => {
		const errors = kidsErrors({
			title: ' ',
			characters: [
				{ key: 'c0', name: '', look: '' },
				{ key: 'c1', name: 'Cat', look: 'x'.repeat(501) },
				{ key: 'c2', name: 'Mira', look: 'Red hair' },
			],
		});
		assert.deepStrictEqual(errors, {
			title: true,
			characters: [
				{ key: 'c0', name: true, look: 'missing' },
				{ key: 'c1', name: false, look: 'tooLong' },
				{ key: 'c2', name: false, look: null },
			],
		});
	});

	it.effect(
		'REQ-754-3: keeps nothing while something is missing, and focuses the first field missing it',
		() =>
			Effect.gen(function* () {
				const s = yield* composer();
				s.send(KidsComposerMessage.Submitted()).expectExact(HtmlCommand.Focus);
				s.resolve(HtmlCommand.Focus, { found: true });
				assert.isTrue(s.model.checked);
				s.send(KidsComposerMessage.ChangedTitle({ text: 'The Brave Cat' }))
					.send(KidsComposerMessage.ChangedName({ key: 'c0', text: 'Mira' }))
					.send(KidsComposerMessage.Submitted())
					.expectExact(HtmlCommand.Focus);
				s.resolve(HtmlCommand.Focus, { found: true });
				assert.isFalse(s.model.writing);
			}),
	);

	it.effect('REQ-754-2, REQ-032: Start writing keeps one comic, then opens its first panel', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(KidsComposerMessage.ChangedTitle({ text: ' The Brave Cat ' }))
				.send(KidsComposerMessage.PickedStyle({ value: 'crayon' }))
				.send(KidsComposerMessage.ChangedName({ key: 'c0', text: 'Mira' }))
				.send(KidsComposerMessage.ChangedLook({ key: 'c0', text: 'Curly red hair' }))
				.send(KidsComposerMessage.AddedCharacter())
				.expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			s.send(KidsComposerMessage.ChangedName({ key: 'c1', text: 'Cat' }))
				.send(KidsComposerMessage.ChangedLook({ key: 'c1', text: 'A small black cat' }))
				.send(KidsComposerMessage.Submitted())
				.expectExact(CreateKidsComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: {
					title: 'The Brave Cat',
					style: 'crayon',
					characters: [
						{ name: 'Mira', look: 'Curly red hair' },
						{ name: 'Cat', look: 'A small black cat' },
					],
				},
			});
			s.keepPending(CreateKidsComic).send(KidsComposerMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(CreateKidsComic, {
				comicId: 'aaaaaaaa-0000-4000-8000-000000000001',
				panelId: 'aaaaaaaa-0000-4000-8000-000000000002',
			});
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('ignores a style that is not one of the six, and keeps the only character', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(KidsComposerMessage.PickedStyle({ value: 'noir' }))
				.send(KidsComposerMessage.RemovedCharacter({ key: 'c0' }))
				.expectNone();
			assert.strictEqual(s.model.style, 'watercolour');
			assert.strictEqual(s.model.characters.length, 1);
		}),
	);

	it.effect('removing a character moves focus to Add another character', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(KidsComposerMessage.AddedCharacter()).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			s.send(KidsComposerMessage.RemovedCharacter({ key: 'c0' })).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(
				s.model.characters.map(({ key }) => key),
				['c1'],
			);
		}),
	);
});
