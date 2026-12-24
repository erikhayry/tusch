import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component, Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { CheckStory, type StoryFix } from '#lib/features/comics/client/check-story.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { RestoreText, RestoreTextFailure } from '#lib/features/comics/client/restore-text.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerEvents, ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

const STORY = 'A fox finds a map in the snow and follows it to the sea. '.repeat(3);
const COMIC_ID = 'aaaaaaaa-0000-4000-8000-0000000000ff';
const state = (panelId: string, caption: string) =>
	({
		_tag: 'Panel',
		panelId,
		captions: [caption],
		dialogue: [],
		visualDescription: 'A road.',
	}) as const;
const fix = (panelId: string, problem: string): StoryFix => ({
	problem,
	why: 'A reader may not know.',
	fix: 'Add a caption',
	step: { kind: 'caption', before: state(panelId, ''), after: state(panelId, 'Lunde, 1931.') },
});
const FIRST = fix('panel-1', 'Panel 1 never says where we are.');
const FIXES = [FIRST, fix('panel-2', 'Panel 2 jumps.')];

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

/** A comic written from a typed story, with its check asked for. */
const written = Effect.map(composer(), (s) => {
	s.send(ComposerMessage.ChangedSource({ text: STORY }))
		.send(ComposerMessage.Submitted())
		.resolve(CreateComic, COMIC_ID)
		.expectExact(CheckStory);
	return s;
});

/** The check on screen, with two things found. */
const checked = Effect.map(written, (s) => {
	s.resolve(CheckStory, { checks: FIXES }).resolve(HtmlCommand.Focus, { found: true });
	return s;
});

describe('Composer story check (#886)', () => {
	it.effect('a written comic is checked, and with nothing to report it opens', () =>
		Effect.gen(function* () {
			const s = yield* written;
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: COMIC_ID });
			assert.isTrue(s.model.running);
			s.resolve(CheckStory, { checks: [] }).expectExact(Router.Push);
			s.resolve(Router.Push, 'navigated');
			assert.isNull(s.model.check);
		}),
	);

	it.effect('a quick strip opens with no check', () =>
		Effect.gen(function* () {
			const s = yield* composer('strip');
			s.send(ComposerMessage.ChangedSource({ text: STORY }))
				.send(ComposerMessage.Submitted())
				.resolve(CreateComic, COMIC_ID)
				.expectExact(Router.Push);
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('what the check found shows in the form\u2019s place', () =>
		Effect.gen(function* () {
			const s = yield* checked;
			assert.isFalse(s.model.running);
			assert.deepStrictEqual(
				s.model.check?.map(({ problem, state: is }) => [problem, is]),
				FIXES.map(({ problem }) => [problem, 'open']),
			);
		}),
	);

	it.effect(
		'a fix is one write of its panel\u2019s new text, and the comic opens with it to undo',
		() =>
			Effect.gen(function* () {
				const s = yield* checked;
				s.send(ComposerMessage.PressedStoryFix({ id: 0 })).expectExact(RestoreText);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: COMIC_ID,
					state: FIRST.step.after,
				});
				// A second press, or another fix, waits for this one.
				s.keepPending(RestoreText)
					.send(ComposerMessage.PressedStoryFix({ id: 0 }))
					.send(ComposerMessage.PressedStoryFix({ id: 1 }));
				assert.strictEqual(s.pending.length, 1);
				s.resolve(RestoreText, Component.noop).resolve(HtmlCommand.Focus, { found: true });
				assert.deepStrictEqual(
					s.model.check?.map(({ state: is }) => is),
					['fixed', 'open'],
				);
				s.send(ComposerMessage.OpenedComic())
					.emitted(ComposerEvents.FixedStory({ comicId: COMIC_ID, steps: [FIRST.step] }))
					.resolve(Router.Push, 'navigated');
			}),
	);

	it.effect('a fix that can\u2019t be saved says so and can be tried again', () =>
		Effect.gen(function* () {
			const s = yield* checked;
			s.send(ComposerMessage.PressedStoryFix({ id: 1 })).fail(
				RestoreText,
				new RestoreTextFailure(),
			);
			assert.isTrue(s.model.fixFailed);
			assert.strictEqual(s.model.check?.[1]?.state, 'open');
			s.send(ComposerMessage.PressedStoryFix({ id: 1 })).expectExact(RestoreText);
			assert.isFalse(s.model.fixFailed);
			s.resolve(RestoreText, Component.noop).resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('Ignore takes a thing away, and the last one opens the comic as it is', () =>
		Effect.gen(function* () {
			const s = yield* checked;
			s.send(ComposerMessage.IgnoredStory({ id: 0 })).resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(
				s.model.check?.map(({ id }) => id),
				[1],
			);
			s.send(ComposerMessage.IgnoredStory({ id: 1 })).expectExact(Router.Push);
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('Open the comic goes on at once, with nothing to undo when nothing was fixed', () =>
		Effect.gen(function* () {
			const s = yield* checked;
			s.send(ComposerMessage.OpenedComic()).expectExact(Router.Push);
			s.resolve(Router.Push, 'navigated');
		}),
	);

	it.effect(
		'Cancel while the story is checked opens the comic, and a late check changes nothing',
		() =>
			Effect.gen(function* () {
				const s = yield* written;
				s.keepPending(CheckStory).send(ComposerMessage.CancelledCreate());
				s.resolve(Router.Push, 'navigated');
				assert.isNull(s.model.check);
			}),
	);
});
