// New comic while a long comic is written part by part (#1074).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { CheckStory } from '#lib/features/comics/client/check-story.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { KeepLongComic, WriteComicPart } from '#lib/features/comics/client/write-long-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ComposerMessage } from './composer/messages';
import { ComposerNoDeps } from './composer';

// A typed story has no questions and no outline, so its writing starts at once.
const STORY = 'A fox finds a map in the snow and follows it to the sea.';
const INPUT = { story: STORY, style: 'anime', panelCount: 45, imageFormat: 'portrait' };
const COMIC_ID = 'aaaaaaaa-0000-4000-8000-000000000001';
const SO_FAR: Comic = {
	id: COMIC_ID,
	title: 'The map',
	style: 'anime',
	characters: [],
	panels: [],
};
const failed = new GenerationFailure({ reason: 'provider', details: null });

const PROPS = {
	title: 'New comic',
	mode: 'full',
	episodeOf: null,
	picking: false,
	choices: [],
	returnTo: { _tag: 'Library', params: {}, search: {} },
} as const;

/** A comic of 45 panels, submitted: its first part is being written. */
const started = Effect.map(Story.make(ComposerNoDeps, PROPS), (s) =>
	s
		.shared(PreferencesNoDeps, {
			locale: 'en',
			theme: 'system',
			provider: 'openai',
			ai: true,
		} as const)
		.keepPending('status')
		.loaded('savedStyles', [])
		.send(ComposerMessage.ChangedSource({ text: STORY }))
		.send(ComposerMessage.UpdatedPanelCount({ value: 45 }))
		.send(ComposerMessage.Submitted())
		.expectExact(WriteComicPart),
);

describe('Composer long comic (#1074)', () => {
	it.effect('writes each part in one run, then keeps the comic and checks its story', () =>
		Effect.gen(function* () {
			const s = yield* started;
			assert.deepStrictEqual(s.pending[0]?.command.args, { input: INPUT, written: null, part: 0 });
			s.resolve(WriteComicPart, SO_FAR).expectExact(WriteComicPart);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: INPUT,
				written: SO_FAR,
				part: 1,
			});
			s.resolve(WriteComicPart, SO_FAR)
				.resolve(WriteComicPart, SO_FAR)
				.expectExact(KeepLongComic)
				.resolve(KeepLongComic, COMIC_ID)
				.expectExact(CheckStory);
			assert.isNull(s.model.long);
			assert.strictEqual(s.model.made, COMIC_ID);
			s.resolve(CheckStory, { checks: [] }).resolve(Router.Push, 'navigated');
		}),
	);

	it.effect('REQ-1074-3: Try again goes on from the part that failed', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.resolve(WriteComicPart, SO_FAR).fail(WriteComicPart, failed);
			assert.isNotNull(s.model.failure);
			s.send(ComposerMessage.Submitted()).expectExact(WriteComicPart);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: INPUT,
				written: SO_FAR,
				part: 1,
			});
			s.fail(WriteComicPart, failed);
		}),
	);

	it.effect('a comic that couldn\u2019t be kept is kept again, not written again', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.resolve(WriteComicPart, SO_FAR)
				.resolve(WriteComicPart, SO_FAR)
				.resolve(WriteComicPart, SO_FAR)
				.fail(KeepLongComic, new GenerationFailure({ reason: 'storage', details: null }))
				.send(ComposerMessage.Submitted())
				.expectExact(KeepLongComic);
			s.fail(KeepLongComic, failed);
		}),
	);

	it.effect('a form changed after the failure, or a closed failure, starts over', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.resolve(WriteComicPart, SO_FAR)
				.fail(WriteComicPart, failed)
				.send(ComposerMessage.UpdatedPanelCount({ value: 30 }))
				.send(ComposerMessage.Submitted())
				.expectExact(WriteComicPart);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: { ...INPUT, panelCount: 30 },
				written: null,
				part: 0,
			});
			s.resolve(WriteComicPart, SO_FAR)
				.fail(WriteComicPart, failed)
				.send(ComposerMessage.ClosedFailure())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.long);
		}),
	);

	it.effect('REQ-1129-1: another earlier comic picked after the failure starts over', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.resolve(WriteComicPart, SO_FAR).fail(WriteComicPart, failed);
			const other: Comic = { ...SO_FAR, id: 'bbbbbbbb-0000-4000-8000-000000000002' };
			s.props({ ...PROPS, episodeOf: other })
				.send(ComposerMessage.Submitted())
				.expectExact(WriteComicPart);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				input: INPUT,
				episodeOf: other.id,
				written: null,
				part: 0,
			});
			s.fail(WriteComicPart, failed);
		}),
	);

	it.effect('REQ-1074-4: Cancel drops the parts and keeps what was typed', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.resolve(WriteComicPart, SO_FAR)
				.keepPending(WriteComicPart)
				.send(ComposerMessage.CancelledCreate())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.long);
			assert.isFalse(s.model.running);
			assert.strictEqual(s.model.source, STORY);
			// A part that still ends changes nothing.
			s.send(ComposerMessage.WroteComicPart({ comic: SO_FAR }));
			assert.isNull(s.model.long);
		}),
	);

	it.effect('REQ-1074-2: 20 panels are never written in parts', () =>
		Effect.gen(function* () {
			const s = yield* started;
			s.fail(WriteComicPart, failed)
				.send(ComposerMessage.UpdatedPanelCount({ value: 20 }))
				.send(ComposerMessage.Submitted())
				.expectExact(CreateComic);
			assert.isNull(s.model.long);
			s.fail(CreateComic, failed);
		}),
	);
});
