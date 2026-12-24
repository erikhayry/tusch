import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { GenerateStyle } from '#lib/features/comics/client/generate-style.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import {
	DeleteStyle,
	SaveStyle,
	SavedStyleStorageError,
} from '#lib/features/comics/client/saved-style-store.ts';
import type { SavedStyle } from '#lib/features/comics/contracts/saved-style.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

const LIBRARY = { _tag: 'Library', params: {}, search: {} } as const;

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const ARTICLE = 'https://example.com/article';
/** A comic from a link asks the AI about the story first (#884); here it asks nothing. */
const NOTHING_TO_ASK = { found: '', questions: [] };
const WORDS = 'moody 90s neon cyberpunk';
const DESCRIPTION = 'Moody 90s neon cyberpunk, with bold ink outlines and soft light';
const NEON: SavedStyle = {
	id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
	name: 'Neon',
	description: DESCRIPTION,
	picture: 'aaaaaaaa-0000-4000-8000-0000000000c2.webp',
};

const composer = (saved: ReadonlyArray<SavedStyle> = []) =>
	Story.make(ComposerNoDeps, {
		title: 'New comic',
		mode: 'full',
		episodeOf: null,
		picking: false,
		choices: [],
		returnTo: LIBRARY,
	}).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, english).keepPending('status').loaded('savedStyles', saved),
		),
	);

describe('Composer styles', () => {
	it.effect('REQ-97-1, REQ-97-3: a custom style sends its description; a preset sends none', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: DESCRIPTION }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic);
			assert.deepInclude(s.pending[0]?.command.args, {
				input: {
					url: ARTICLE,
					style: 'custom',
					customStyle: DESCRIPTION,
					imageFormat: 'portrait',
				},
			});
			s.keepPending(CreateComic)
				.send(ComposerMessage.CancelledCreate())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(ComposerMessage.PickedStyle({ value: 'anime' }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic);
			assert.deepInclude(s.pending[0]?.command.args, {
				input: { url: ARTICLE, style: 'anime', imageFormat: 'portrait' },
			});
			s.keepPending(CreateComic)
				.send(ComposerMessage.CancelledCreate())
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('REQ-97-2: a description under 10 characters makes no comic', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: '  123456789 ' }))
				.send(ComposerMessage.Submitted())
				.expectNone();
			assert.strictEqual(s.model.errors.customStyle, 'tooShort');
		}),
	);

	it.effect('REQ-602-2: generating needs a few words, and sends nothing without them', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: '   ' }))
				.send(ComposerMessage.RequestedStyle())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.errors.customStyle, 'noWords');
			assert.isFalse(s.model.generating);
		}),
	);

	it.effect('REQ-602-1, REQ-032: one generation at a time; its result fills the description', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: WORDS }))
				.send(ComposerMessage.RequestedStyle())
				.expectExact(GenerateStyle)
				.keepPending(GenerateStyle)
				.send(ComposerMessage.RequestedStyle());
			assert.strictEqual(s.pending.length, 1);
			assert.deepStrictEqual(s.pending[0]?.command.args, { words: WORDS });
			s.resolve(GenerateStyle, { name: 'Neon', description: DESCRIPTION, picture: 'AAAA' }).resolve(
				HtmlCommand.Focus,
				{ found: true },
			);
			assert.strictEqual(s.model.customStyle, DESCRIPTION);
			assert.deepStrictEqual(s.model.generated, { name: 'Neon', picture: 'AAAA' });
			assert.isFalse(s.model.pictureFailed);
		}),
	);

	it.effect('REQ-602-5, REQ-602-6: a failure keeps the words; a missing picture says so', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: WORDS }))
				.send(ComposerMessage.RequestedStyle())
				.fail(GenerateStyle, new GenerationFailure({ reason: 'provider', details: null }));
			assert.strictEqual(s.model.customStyle, WORDS);
			assert.strictEqual(s.model.styleFailure?.reason, 'provider');
			s.send(ComposerMessage.RequestedStyle())
				.resolve(GenerateStyle, { name: 'Neon', description: DESCRIPTION })
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isTrue(s.model.pictureFailed);
			assert.isNull(s.model.styleFailure);
		}),
	);

	it.effect('REQ-604-1: Save style keeps the edited description and chooses the new card', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.PickedStyle({ value: 'custom' }))
				.send(ComposerMessage.ChangedCustomStyle({ text: WORDS }))
				.send(ComposerMessage.RequestedStyle())
				.resolve(GenerateStyle, { name: 'Neon', description: DESCRIPTION, picture: 'AAAA' })
				.resolve(HtmlCommand.Focus, { found: true })
				.send(ComposerMessage.ChangedCustomStyle({ text: `${DESCRIPTION}, at night` }))
				.send(ComposerMessage.RequestedSaveStyle())
				.expectExact(SaveStyle);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				style: { name: 'Neon', description: `${DESCRIPTION}, at night`, picture: 'AAAA' },
			});
			s.resolve(SaveStyle, NEON.id)
				.loaded('savedStyles', [NEON])
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.savedStyle, NEON.id);
			assert.strictEqual(s.model.customStyle, '');
			assert.isNull(s.model.generated);
		}),
	);

	it.effect('REQ-604-3: a saved style is sent as Custom with its description', () =>
		Effect.gen(function* () {
			const s = yield* composer([NEON]);
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.PickedStyle({ value: NEON.id }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic);
			assert.deepInclude(s.pending[0]?.command.args, {
				input: { url: ARTICLE, style: 'custom', customStyle: DESCRIPTION, imageFormat: 'portrait' },
			});
			s.keepPending(CreateComic)
				.send(ComposerMessage.CancelledCreate())
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('REQ-604-4: Delete style asks first, then gives way to Anime', () =>
		Effect.gen(function* () {
			const s = yield* composer([NEON]);
			s.send(ComposerMessage.PickedStyle({ value: NEON.id }))
				.send(ComposerMessage.OpenedStyleMenu({ id: NEON.id }))
				.send(ComposerMessage.PickedStyleAction({ id: NEON.id, action: 'delete' }))
				.expectNone();
			assert.strictEqual(s.model.confirmingStyle, NEON.id);
			s.send(ComposerMessage.ConfirmedStyleDelete())
				.expectExact(DeleteStyle)
				.keepPending(DeleteStyle)
				.send(ComposerMessage.ConfirmedStyleDelete());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(DeleteStyle, undefined).loaded('savedStyles', []).expectNone();
			// Focus moves to the chosen card only once the dialog has closed.
			assert.strictEqual(s.model.refocus, 'card');
			s.send(ComposerMessage.SettledStyleDialog())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.refocus);
			assert.strictEqual(s.model.style, 'anime');
			assert.isNull(s.model.savedStyle);
		}),
	);

	it.effect('REQ-604-5: cancelling the delete keeps the style and deletes nothing', () =>
		Effect.gen(function* () {
			const s = yield* composer([NEON]);
			s.send(ComposerMessage.PickedStyleAction({ id: NEON.id, action: 'delete' }))
				.send(ComposerMessage.CancelledStyleDelete())
				.expectNone();
			assert.isNull(s.model.confirmingStyle);
			assert.deepStrictEqual(s.model.refocus, { menu: NEON.id });
			s.send(ComposerMessage.SettledStyleDialog())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.refocus);
		}),
	);

	it.effect('a style that can\u2019t be kept says so', () =>
		Effect.gen(function* () {
			const s = yield* composer([NEON]);
			s.send(ComposerMessage.PickedStyleAction({ id: NEON.id, action: 'delete' }))
				.send(ComposerMessage.ConfirmedStyleDelete())
				.fail(DeleteStyle, new SavedStyleStorageError())
				.loaded('savedStyles', [NEON]);
			assert.isTrue(s.model.styleStorageFailed);
			assert.isNull(s.model.confirmingStyle);
		}),
	);
});
