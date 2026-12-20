import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SetBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
import type { Comic } from '#lib/types/comic.ts';
import { BoxLooksFormMessage, BoxLooksFormNoDeps } from './box-looks-form';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = { ...(example as Comic), style: 'manga' as const };

const form = (props: Comic = comic) => Story.make(BoxLooksFormNoDeps, { comic: props });

describe('BoxLooksForm', () => {
	it.effect('REQ-498-4: saves the picked caption look and keeps the speech look', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' }))
				.send(BoxLooksFormMessage.Submitted())
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'noir', speech: 'manga' },
			});
			assert.isTrue(s.model.saving);
			s.resolve(SetBoxLooks, Component.noop);
			assert.strictEqual(s.model.notice, 'saved');
			assert.isNull(s.model.picked.caption);
		}),
	);

	it.effect('REQ-540-6: refuses a code that isn\u2019t a colour, and saves nothing', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'caption' }))
				.send(BoxLooksFormMessage.ChangedCode({ kind: 'caption', code: 'pink' }))
				.send(BoxLooksFormMessage.Submitted());
			assert.lengthOf(s.pending, 0);
			assert.isTrue(s.model.refused.caption);
			assert.isFalse(s.model.refused.speech);
		}),
	);

	it.effect('REQ-540-1: keeps an own colour as upper-case #RRGGBB', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'speech' }))
				.send(BoxLooksFormMessage.ChangedCode({ kind: 'speech', code: ' #1e3a8a ' }))
				.send(BoxLooksFormMessage.Submitted())
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'manga', speech: 'manga', speechColour: '#1E3A8A' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);

	it.effect('REQ-540-4: turning an own colour off saves the look\u2019s own colour', () =>
		Effect.gen(function* () {
			const s = yield* form({
				...comic,
				boxLooks: { caption: 'classic-marvel', speech: 'manga', captionColour: '#FFB3C6' },
			});
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'caption' }))
				.send(BoxLooksFormMessage.Submitted())
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'classic-marvel', speech: 'manga' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);

	it.effect('#786: saves a radius moved by the slider, and keeps it when the look changes', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.MovedRadius({ kind: 'caption', value: 8 }))
				.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' }))
				.send(BoxLooksFormMessage.Submitted())
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'noir', speech: 'manga', captionRadius: 8 },
			});
			s.resolve(SetBoxLooks, Component.noop);
			assert.isNull(s.model.radii.caption);
		}),
	);

	it.effect('#786: ignores a radius outside 0 to 24', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.MovedRadius({ kind: 'speech', value: 30 }));
			assert.isNull(s.model.radii.speech);
		}),
	);

	it.effect('#786: "Use the look\u2019s corners" saves the looks with no radius', () =>
		Effect.gen(function* () {
			const s = yield* form({
				...comic,
				boxLooks: { caption: 'manga', speech: 'anime', speechRadius: 4 },
			});
			s.send(BoxLooksFormMessage.UsedLookRadius({ kind: 'speech' }))
				.send(BoxLooksFormMessage.Submitted())
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'manga', speech: 'anime' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);
});
