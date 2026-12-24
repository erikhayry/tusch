import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { CreateWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

const LIBRARY = { _tag: 'Library', params: {}, search: {} } as const;

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const ARTICLE = 'https://example.com/article';
/** A comic from a link asks the AI about the story first (#884); here it asks nothing. */
const NOTHING_TO_ASK = { found: '', questions: [] };

const composer = (mode: 'full' | 'strip' | 'written' = 'full') =>
	Story.make(ComposerNoDeps, {
		title: 'New comic',
		mode,
		episodeOf: null,
		picking: false,
		choices: [],
		returnTo: LIBRARY,
	}).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, english).keepPending('status').loaded('savedStyles', []),
		),
	);

const CAPTAIN = '00000000-0000-4000-8000-000000000002';

const COMIC = {
	_tag: 'Comic',
	params: { comicId: '00000000-0000-4000-8000-000000000001' },
	search: {},
} as const;

const picker = (returnTo: typeof LIBRARY | typeof COMIC = LIBRARY) =>
	Story.make(ComposerNoDeps, {
		title: 'New comic',
		mode: 'episode',
		episodeOf: null,
		picking: true,
		choices: [{ id: CAPTAIN, title: 'The Captain' }],
		returnTo,
	}).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, english).keepPending('status').loaded('savedStyles', []),
		),
	);

describe('Composer', () => {
	it.effect(
		'New episode picks its comic into the address, and sends nothing without one (#791)',
		() =>
			Effect.gen(function* () {
				const s = yield* picker();
				s.send(ComposerMessage.Submitted()).expectNone();
				s.send(ComposerMessage.OpenedEpisodePicker());
				assert.isTrue(s.model.episodePickerOpen);
				s.send(ComposerMessage.PickedEpisodeComic({ id: CAPTAIN })).expectExact(Router.Replace);
				assert.isFalse(s.model.episodePickerOpen);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					route: { _tag: 'Composer', params: {}, search: { mode: 'episode', episodeOf: CAPTAIN } },
				});
				s.resolve(Router.Replace, 'navigated');
			}),
	);

	it.effect('Close goes back to the comic it was opened over (#791)', () =>
		Effect.gen(function* () {
			const s = yield* picker(COMIC);
			s.send(ComposerMessage.Closed()).expectExact(Router.Replace);
			assert.deepStrictEqual(s.pending[0]?.command.args, { route: COMIC });
			s.resolve(Router.Replace, 'navigated');
		}),
	);

	it.effect('keeps the kind in the address, and Close goes back to the library (#789)', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.PickedMode({ mode: 'written' })).expectExact(Router.Replace);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				route: { _tag: 'Composer', params: {}, search: { mode: 'written' } },
			});
			s.resolve(Router.Replace, 'navigated');
			s.send(ComposerMessage.PickedMode({ mode: 'full' })).expectExact(Router.Replace);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				route: { _tag: 'Composer', params: {}, search: {} },
			});
			s.resolve(Router.Replace, 'navigated');
			s.send(ComposerMessage.Closed()).expectExact(Router.Replace);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				route: { _tag: 'Library', params: {}, search: {} },
			});
			s.resolve(Router.Replace, 'navigated');
		}),
	);

	it.effect('sends nothing for invalid input and marks the field (REQ-007)', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			// Focus goes to Source, which says why (#789).
			s.send(ComposerMessage.Submitted())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.errors.source, 'missing');
			// A changed field is no longer marked (REQ-201-3).
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }));
			assert.isNull(s.model.errors.source);
		}),
	);

	it.effect('marks an invalid panel count and sends nothing (REQ-289-2)', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.UpdatedPanelCount({ value: 101 }))
				.send(ComposerMessage.Submitted())
				.expectNone();
			assert.isTrue(s.model.errors.panelCount);
		}),
	);

	it.effect('makes one comic however often it is submitted (REQ-032)', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.PickedStyle({ value: 'noir' }))
				.send(ComposerMessage.PickedImageFormat({ value: 'both' }))
				.send(ComposerMessage.UpdatedPanelCount({ value: 3 }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: { url: ARTICLE, style: 'noir', panelCount: 3, imageFormat: 'both' },
			});
			s.keepPending(CreateComic).send(ComposerMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			assert.strictEqual(s.model.runs, 1);
			s.fail(CreateComic, new GenerationFailure({ reason: 'connection', details: null }));
		}),
	);

	it.effect(
		'ignores a style or format it doesn\u2019t know, and no longer offers Landscape only',
		() =>
			Effect.gen(function* () {
				const s = yield* composer();
				s.send(ComposerMessage.PickedStyle({ value: 'not-a-style' }))
					.send(ComposerMessage.PickedImageFormat({ value: 'square' }))
					.send(ComposerMessage.PickedImageFormat({ value: 'landscape' }));
				assert.deepStrictEqual([s.model.style, s.model.imageFormat], ['anime', 'portrait']);
			}),
	);

	it.effect('Cancel stops the request and shows the form again with what was typed', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic)
				.keepPending(CreateComic)
				.send(ComposerMessage.CancelledCreate())
				// Focus goes back to "Create comic" as the card goes.
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.running);
			assert.strictEqual(s.model.source, ARTICLE);
		}),
	);

	it.effect('a failure keeps every input, and Try again sends it again', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic)
				.fail(
					CreateComic,
					new GenerationFailure({ reason: 'rateLimited', details: 'rate_limited' }),
				);
			assert.deepStrictEqual(s.model.failure, { reason: 'rateLimited', details: 'rate_limited' });
			assert.strictEqual(s.model.source, ARTICLE);
			s.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, NOTHING_TO_ASK)
				.resolve(OutlineStory, { pages: [] })
				.expectExact(CreateComic);
			assert.isNull(s.model.failure);
			assert.strictEqual(s.model.runs, 2);
			s.fail(CreateComic, new GenerationFailure({ reason: 'connection', details: null }));
		}),
	);

	it.effect(
		'a quick strip sends the source and its own style, and keeps both across modes (REQ-583-1, REQ-583-3)',
		() =>
			Effect.gen(function* () {
				const s = yield* composer('strip');
				assert.strictEqual(s.model.stripStyle, 'newspaper-strip');
				s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
					.send(ComposerMessage.PickedStyle({ value: 'noir' }))
					// Full comic keeps its own style; the source carries over.
					.send(ComposerMessage.PickedMode({ mode: 'full' }))
					.resolve(Router.Replace, 'navigated');
				assert.deepStrictEqual([s.model.style, s.model.source], ['anime', ARTICLE]);
				s.send(ComposerMessage.PickedMode({ mode: 'strip' }))
					.resolve(Router.Replace, 'navigated')
					.send(ComposerMessage.Submitted())
					.expectExact(CreateComic);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					input: { url: ARTICLE, style: 'noir', imageFormat: 'portrait', layout: 'strip' },
				});
				// A failure keeps the mode, the source and the style (REQ-583-5).
				s.fail(CreateComic, new GenerationFailure({ reason: 'provider', details: null }));
				assert.deepStrictEqual(
					[s.model.mode, s.model.source, s.model.stripStyle],
					['strip', ARTICLE, 'noir'],
				);
			}),
	);

	it.effect('REQ-494-3: Write my own needs a title, and asks for nothing else', () =>
		Effect.gen(function* () {
			const s = yield* composer('written');
			s.send(ComposerMessage.ChangedTitle({ text: '   ' }))
				.send(ComposerMessage.Submitted())
				.expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			assert.isTrue(s.model.titleMissing);
			s.send(ComposerMessage.ChangedTitle({ text: ' The Lost Map ' }));
			assert.isFalse(s.model.titleMissing);
			s.send(ComposerMessage.PickedStyle({ value: 'noir' }))
				.send(ComposerMessage.PickedImageFormat({ value: 'portrait' }))
				.send(ComposerMessage.Submitted())
				.expectExact(CreateWrittenComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: { title: 'The Lost Map', style: 'noir', imageFormat: 'portrait' },
			});
			// REQ-032: a repeat while it is kept makes no second comic.
			s.keepPending(CreateWrittenComic).send(ComposerMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(CreateWrittenComic, 'aaaaaaaa-0000-4000-8000-0000000000ff');
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect(
		"REQ-499-2, REQ-499-4: an episode starts in the earlier comic's style and format, and continues it",
		() =>
			Effect.gen(function* () {
				const earlier = {
					id: 'aaaaaaaa-0000-4000-8000-0000000000e1',
					title: 'The Lost Map',
					style: 'noir' as const,
					imageFormat: 'both' as const,
					panels: [],
					characters: [],
				};
				const s = yield* episodeComposer(earlier);
				assert.strictEqual(s.model.style, 'noir');
				assert.strictEqual(s.model.imageFormat, 'both');
				assert.strictEqual(s.model.storyKind, 'continue');
				s.send(ComposerMessage.Submitted()).expectExact(CreateComic);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					input: { style: 'noir', imageFormat: 'both', storyKind: 'continue' },
					episodeOf: earlier.id,
				});
				s.keepPending(CreateComic)
					.send(ComposerMessage.CancelledCreate())
					.resolve(HtmlCommand.Focus, { found: true });
			}),
	);

	it.effect(
		'REQ-416-3: an episode of a Landscape only comic, or one with no format, is Pages',
		() =>
			Effect.gen(function* () {
				const wide: Comic = {
					id: 'aaaaaaaa-0000-4000-8000-0000000000e2',
					title: 'Wide',
					style: 'noir',
					panels: [],
					characters: [],
				};
				for (const earlier of [{ ...wide, imageFormat: 'landscape' as const }, wide]) {
					const s = yield* episodeComposer(earlier);
					assert.strictEqual(s.model.imageFormat, 'both');
				}
			}),
	);
});

const episodeComposer = (earlier: Comic) =>
	Story.make(ComposerNoDeps, {
		title: 'New comic',
		mode: 'episode',
		episodeOf: earlier,
		picking: false,
		choices: [],
		returnTo: LIBRARY,
	}).pipe(
		Effect.map((story) =>
			story.shared(PreferencesNoDeps, english).keepPending('status').loaded('savedStyles', []),
		),
	);
