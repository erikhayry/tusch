import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { STORY_ANSWER_MAX_LENGTH } from '#lib/features/comics/contracts/story-questions.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

const ARTICLE = 'https://example.com/article';
const STORY = 'A fox finds a map in the snow and follows it to the sea. '.repeat(3);
const ASKED = {
	found: 'A strike that ended in shots.',
	questions: [
		{ question: 'Whose story is it?', answers: ['The marchers', 'A soldier', 'A reporter'] },
		{ question: 'How does it end?', answers: ['With the shots', 'With what came after'] },
	],
};
const INPUT = { url: ARTICLE, style: 'anime', imageFormat: 'portrait' };
/** The AI gave no outline, so the comic is written at once (#885). */
const NO_OUTLINE = { pages: [] };
const failed = new GenerationFailure({ reason: 'connection', details: null });

const composer = (mode: 'full' | 'strip' = 'full') =>
	Story.make(ComposerNoDeps, {
		title: 'New comic',
		mode,
		episodeOf: null,
		picking: false,
		choices: [],
		returnTo: { _tag: 'Library', params: {}, search: {} } as const,
	}).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, {
					locale: 'en',
					theme: 'system',
					provider: 'openai',
					ai: true,
				} as const)
				.keepPending('status')
				.loaded('savedStyles', []),
		),
	);

/** A comic from a link, submitted, with the AI's questions on screen. */
const asked = Effect.map(composer(), (s) => {
	s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
		.send(ComposerMessage.Submitted())
		.expectExact(AskStoryQuestions)
		.resolve(AskStoryQuestions, ASKED)
		.resolve(HtmlCommand.Focus, { found: true });
	return s;
});

describe('Composer story questions (#884)', () => {
	it.effect('a comic from a link is read first, and one with nothing to ask is written', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.expectExact(AskStoryQuestions);
			assert.deepStrictEqual(s.pending[0]?.command.args, { input: INPUT });
			assert.isTrue(s.model.running);
			// REQ-032: a repeat while the article is read asks nothing twice.
			s.keepPending(AskStoryQuestions).send(ComposerMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(AskStoryQuestions, { found: 'A plain story.', questions: [] })
				.resolve(OutlineStory, NO_OUTLINE)
				.expectExact(CreateComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, { input: INPUT });
			assert.isNull(s.model.story);
			s.fail(CreateComic, failed);
		}),
	);

	it.effect('the questions show with each recommendation picked, and the picks are sent', () =>
		Effect.gen(function* () {
			const s = yield* asked;
			assert.isFalse(s.model.running);
			assert.deepStrictEqual(s.model.story, { ...ASKED, picks: [0, 0] });
			s.send(ComposerMessage.PickedStoryAnswer({ question: 1, answer: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(ComposerMessage.AnsweredStory({ skipped: false }))
				.resolve(OutlineStory, NO_OUTLINE)
				.expectExact(CreateComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: {
					...INPUT,
					answers: [
						{ question: 'Whose story is it?', answer: 'The marchers' },
						{ question: 'How does it end?', answer: 'With what came after' },
					],
				},
			});
			assert.isTrue(s.model.running);
			assert.isNull(s.model.story);
			// The questions are gone, so a second press writes nothing twice.
			s.keepPending(CreateComic).send(ComposerMessage.AnsweredStory({ skipped: false }));
			assert.strictEqual(s.pending.length, 1);
			s.fail(CreateComic, failed);
		}),
	);

	it.effect('Skip questions writes with the recommended answers, whatever was picked', () =>
		Effect.gen(function* () {
			const s = yield* asked;
			s.send(ComposerMessage.PickedStoryAnswer({ question: 0, answer: 2 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(ComposerMessage.AnsweredStory({ skipped: true }))
				.resolve(OutlineStory, NO_OUTLINE)
				.expectExact(CreateComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: {
					...INPUT,
					answers: [
						{ question: 'Whose story is it?', answer: 'The marchers' },
						{ question: 'How does it end?', answer: 'With the shots' },
					],
				},
			});
			s.fail(CreateComic, failed);
		}),
	);

	it.effect('Back leaves the questions for the form, with what was typed', () =>
		Effect.gen(function* () {
			const s = yield* asked;
			s.send(ComposerMessage.CancelledCreate()).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.story);
			assert.isNull(s.model.pending);
			assert.strictEqual(s.model.source, ARTICLE);
			// A late answer to a request that was left changes nothing.
			s.send(ComposerMessage.GotStoryQuestions(ASKED)).expectNone();
			assert.isNull(s.model.story);
		}),
	);

	it.effect('Cancel while the article is read stops it (REQ-301-4)', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.keepPending(AskStoryQuestions)
				.send(ComposerMessage.CancelledCreate())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.running);
			assert.isNull(s.model.pending);
		}),
	);

	it.effect('a typed story and a quick strip ask nothing', () =>
		Effect.gen(function* () {
			const typed = yield* composer();
			typed
				.send(ComposerMessage.ChangedSource({ text: STORY }))
				.send(ComposerMessage.Submitted())
				.expectExact(CreateComic)
				.fail(CreateComic, failed);
			const strip = yield* composer('strip');
			strip
				.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.expectExact(CreateComic)
				.fail(CreateComic, failed);
		}),
	);

	it.effect('a long question or answer is cut to what the request takes', () =>
		Effect.gen(function* () {
			const s = yield* composer();
			const long = 'a'.repeat(STORY_ANSWER_MAX_LENGTH + 50);
			s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
				.send(ComposerMessage.Submitted())
				.resolve(AskStoryQuestions, {
					found: '',
					questions: [{ question: long, answers: [long, 'Short'] }],
				})
				.resolve(HtmlCommand.Focus, { found: true })
				.send(ComposerMessage.AnsweredStory({ skipped: false }))
				.resolve(OutlineStory, NO_OUTLINE)
				.expectExact(CreateComic);
			const cut = 'a'.repeat(STORY_ANSWER_MAX_LENGTH);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: { ...INPUT, answers: [{ question: cut, answer: cut }] },
			});
			s.fail(CreateComic, failed);
		}),
	);

	describe('the outline (#885)', () => {
		const PAGES = [
			{ line: 'They set out.', panels: 2 as const },
			{ line: 'Soldiers wait.', panels: 1 as const },
			{ line: 'The shots.', panels: 4 as const },
		];
		const ANSWERS = [
			{ question: 'Whose story is it?', answer: 'The marchers' },
			{ question: 'How does it end?', answer: 'With the shots' },
		];
		/** The questions answered, with the AI's outline on screen. */
		const outlined = Effect.map(asked, (s) => {
			s.send(ComposerMessage.AnsweredStory({ skipped: false }))
				.expectExact(OutlineStory)
				.resolve(OutlineStory, { pages: PAGES })
				.resolve(HtmlCommand.Focus, { found: true });
			return s;
		});
		const lines = (s: {
			readonly model: { readonly outline: ReadonlyArray<{ line: string }> | null };
		}) => s.model.outline?.map(({ line }) => line);

		it.effect('the outline is asked for with the answers, and shows in the form\u2019s place', () =>
			Effect.gen(function* () {
				const s = yield* asked;
				s.send(ComposerMessage.AnsweredStory({ skipped: false })).expectExact(OutlineStory);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					input: { ...INPUT, answers: ANSWERS },
				});
				assert.isTrue(s.model.running && s.model.outlining);
				s.resolve(OutlineStory, { pages: PAGES }).resolve(HtmlCommand.Focus, { found: true });
				assert.isFalse(s.model.running);
				assert.isTrue(s.model.onOutline);
				assert.deepStrictEqual(
					lines(s),
					PAGES.map(({ line }) => line),
				);
			}),
		);

		it.effect('with nothing to ask, the outline comes straight after the reading', () =>
			Effect.gen(function* () {
				const s = yield* composer();
				s.send(ComposerMessage.ChangedSource({ text: ARTICLE }))
					.send(ComposerMessage.Submitted())
					.resolve(AskStoryQuestions, { found: '', questions: [] })
					.expectExact(OutlineStory)
					.resolve(OutlineStory, { pages: PAGES })
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isNull(s.model.story);
				assert.isTrue(s.model.onOutline);
				// No questions to go back to: Back there is the form's.
				s.send(ComposerMessage.LeftOutline()).expectNone();
				assert.isTrue(s.model.onOutline);
				s.send(ComposerMessage.CancelledCreate()).resolve(HtmlCommand.Focus, { found: true });
				assert.isNull(s.model.outline);
			}),
		);

		it.effect('lines, counts, order and pages change, and the comic is written from them', () =>
			Effect.gen(function* () {
				const s = yield* outlined;
				s.send(ComposerMessage.ChangedOutlineLine({ id: 0, text: '  They march.  ' }))
					.send(ComposerMessage.PickedOutlinePanels({ id: 0, value: '4' }))
					// A count a page can't have changes nothing.
					.send(ComposerMessage.PickedOutlinePanels({ id: 0, value: '3' }))
					.send(ComposerMessage.MovedOutlinePage({ id: 2, by: -1 }))
					.send(ComposerMessage.DeletedOutlinePage({ id: 1 }))
					.resolve(HtmlCommand.Focus, { found: true })
					.send(ComposerMessage.AddedOutlinePage())
					.resolve(HtmlCommand.Focus, { found: true })
					.send(ComposerMessage.ChangedOutlineLine({ id: 3, text: 'After.' }))
					// A page left without a line is left out.
					.send(ComposerMessage.AddedOutlinePage())
					.resolve(HtmlCommand.Focus, { found: true })
					.send(ComposerMessage.WroteOutline())
					.expectExact(CreateComic);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					input: {
						...INPUT,
						answers: ANSWERS,
						outline: [
							{ line: 'They march.', panels: 4 },
							{ line: 'The shots.', panels: 4 },
							{ line: 'After.', panels: 2 },
						],
					},
				});
				assert.isNull(s.model.outline);
				// The outline is gone, so a second press writes nothing twice.
				s.keepPending(CreateComic).send(ComposerMessage.WroteOutline());
				assert.strictEqual(s.pending.length, 1);
				s.fail(CreateComic, failed);
			}),
		);

		it.effect('Back goes to the questions, and the outline keeps its changes', () =>
			Effect.gen(function* () {
				const s = yield* outlined;
				s.send(ComposerMessage.ChangedOutlineLine({ id: 1, text: 'A long wait.' }))
					.send(ComposerMessage.LeftOutline())
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isFalse(s.model.onOutline);
				assert.isNotNull(s.model.story);
				// On again asks for no new outline, and sends the answers as they now are.
				s.send(ComposerMessage.PickedStoryAnswer({ question: 0, answer: 1 }))
					.resolve(HtmlCommand.Focus, { found: true })
					.send(ComposerMessage.AnsweredStory({ skipped: false }))
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true });
				assert.strictEqual(lines(s)?.[1], 'A long wait.');
				s.send(ComposerMessage.WroteOutline()).expectExact(CreateComic);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					input: {
						...INPUT,
						answers: [{ question: 'Whose story is it?', answer: 'A soldier' }, ANSWERS[1]],
						outline: [PAGES[0], { line: 'A long wait.', panels: 1 }, PAGES[2]],
					},
				});
				s.fail(CreateComic, failed);
			}),
		);

		it.effect('an outline with no line on any page says so and writes nothing', () =>
			Effect.gen(function* () {
				const s = yield* outlined;
				for (const id of [0, 1, 2]) {
					s.send(ComposerMessage.ChangedOutlineLine({ id, text: ' ' }));
				}
				s.send(ComposerMessage.WroteOutline())
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isTrue(s.model.outlineEmpty);
				s.send(ComposerMessage.ChangedOutlineLine({ id: 0, text: 'They march.' }));
				assert.isFalse(s.model.outlineEmpty);
			}),
		);

		it.effect(
			'Cancel while the outline is written stops it, and a late outline changes nothing',
			() =>
				Effect.gen(function* () {
					const s = yield* asked;
					s.send(ComposerMessage.AnsweredStory({ skipped: true }))
						.keepPending(OutlineStory)
						.send(ComposerMessage.CancelledCreate())
						.resolve(HtmlCommand.Focus, { found: true });
					assert.isFalse(s.model.running || s.model.outlining);
					s.send(ComposerMessage.GotOutline({ pages: PAGES })).expectNone();
					assert.isNull(s.model.outline);
				}),
		);
	});
});
