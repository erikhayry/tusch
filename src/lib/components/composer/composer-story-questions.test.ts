import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { AskStoryQuestions } from '#lib/features/comics/client/ask-story-questions.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { STORY_ANSWER_MAX_LENGTH } from '#lib/features/comics/contracts/story-questions.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerMessage, ComposerNoDeps } from './composer';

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
				.shared(PreferencesNoDeps, { locale: 'en', theme: 'system' } as const)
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
			s.resolve(AskStoryQuestions, { found: 'A plain story.', questions: [] }).expectExact(
				CreateComic,
			);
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
				.send(ComposerMessage.AnsweredStory({ skipped: false }))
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
				.send(ComposerMessage.AnsweredStory({ skipped: true }))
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
				.expectExact(CreateComic);
			const cut = 'a'.repeat(STORY_ANSWER_MAX_LENGTH);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: { ...INPUT, answers: [{ question: cut, answer: cut }] },
			});
			s.fail(CreateComic, failed);
		}),
	);
});
