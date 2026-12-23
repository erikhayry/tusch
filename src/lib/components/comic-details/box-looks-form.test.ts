import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SetBoxLooks, SetBoxLooksFailure } from '#lib/features/comics/client/set-box-looks.ts';
import type { Comic } from '#lib/types/comic.ts';
import { BoxLooksFormMessage } from './box-looks-form/model';
import { BoxLooksFormNoDeps } from './box-looks-form';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = { ...(example as Comic), style: 'manga' as const };

const form = (props: Comic = comic) => Story.make(BoxLooksFormNoDeps, { comic: props });

describe('BoxLooksForm', () => {
	it.effect(
		'REQ-498-4, #806: a picked caption look is written at once, keeping the speech look',
		() =>
			Effect.gen(function* () {
				const s = yield* form();
				s.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' })).expectExact(
					SetBoxLooks,
				);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: comic.id,
					boxLooks: { caption: 'noir', speech: 'manga' },
				});
				s.resolve(SetBoxLooks, Component.noop);
				assert.isFalse(s.model.notSaved);
			}),
	);

	it.effect('#806: a second change while the first is written is written after it', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' }))
				.keepPending(SetBoxLooks)
				.send(BoxLooksFormMessage.PickedLook({ kind: 'speech', value: 'pop-art' }));
			assert.deepStrictEqual(
				s.pending.map(({ command }) => command.args),
				[
					{ comicId: comic.id, boxLooks: { caption: 'noir', speech: 'manga' } },
					{ comicId: comic.id, boxLooks: { caption: 'noir', speech: 'pop-art' } },
				],
			);
			s.resolve(SetBoxLooks, Component.noop).resolve(SetBoxLooks, Component.noop);
		}),
	);

	it.effect('#806: a failed write is said, and the next kept one clears it', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' })).fail(
				SetBoxLooks,
				new SetBoxLooksFailure(),
			);
			assert.isTrue(s.model.notSaved);
			s.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'manga' })).resolve(
				SetBoxLooks,
				Component.noop,
			);
			assert.isFalse(s.model.notSaved);
		}),
	);

	it.effect('REQ-540-6: refuses a code that isn\u2019t a colour, and writes nothing', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'caption' })).resolve(
				SetBoxLooks,
				Component.noop,
			);
			s.send(BoxLooksFormMessage.ChangedCode({ kind: 'caption', code: 'pink' })).send(
				BoxLooksFormMessage.CommittedCode({ kind: 'caption' }),
			);
			assert.lengthOf(s.pending, 0);
			assert.isTrue(s.model.refused.caption);
			assert.isFalse(s.model.refused.speech);
			// Escape puts the code back as it is saved.
			s.send(BoxLooksFormMessage.EscapedCode({ kind: 'caption' }));
			assert.isNull(s.model.codes.caption);
			assert.isFalse(s.model.refused.caption);
		}),
	);

	it.effect('REQ-540-1: keeps an own colour as upper-case #RRGGBB, written on Enter', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'speech' })).resolve(
				SetBoxLooks,
				Component.noop,
			);
			s.send(BoxLooksFormMessage.ChangedCode({ kind: 'speech', code: ' #1e3a8a ' }))
				.send(BoxLooksFormMessage.CommittedCode({ kind: 'speech' }))
				.expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'manga', speech: 'manga', speechColour: '#1E3A8A' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);

	it.effect('REQ-540-4: turning an own colour off writes the look\u2019s own colour', () =>
		Effect.gen(function* () {
			const s = yield* form({
				...comic,
				boxLooks: { caption: 'classic-marvel', speech: 'manga', captionColour: '#FFB3C6' },
			});
			s.send(BoxLooksFormMessage.ToggledOwn({ kind: 'caption' })).expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'classic-marvel', speech: 'manga' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);

	it.effect(
		'#786: writes a radius when the slider is let go, and keeps it when the look changes',
		() =>
			Effect.gen(function* () {
				const s = yield* form();
				s.send(BoxLooksFormMessage.MovedRadius({ kind: 'caption', value: 8 }));
				assert.lengthOf(s.pending, 0);
				s.send(BoxLooksFormMessage.CommittedRadius({ kind: 'caption' }))
					.resolve(SetBoxLooks, Component.noop)
					.send(BoxLooksFormMessage.PickedLook({ kind: 'caption', value: 'noir' }))
					.expectExact(SetBoxLooks);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: comic.id,
					boxLooks: { caption: 'noir', speech: 'manga', captionRadius: 8 },
				});
				s.resolve(SetBoxLooks, Component.noop);
			}),
	);

	it.effect('#786: ignores a radius outside 0 to 24', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(BoxLooksFormMessage.MovedRadius({ kind: 'speech', value: 30 }));
			assert.isNull(s.model.radii.speech);
		}),
	);

	it.effect('#786: "Use the look\u2019s corners" writes the looks with no radius', () =>
		Effect.gen(function* () {
			const s = yield* form({
				...comic,
				boxLooks: { caption: 'manga', speech: 'anime', speechRadius: 4 },
			});
			s.send(BoxLooksFormMessage.UsedLookRadius({ kind: 'speech' })).expectExact(SetBoxLooks);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				boxLooks: { caption: 'manga', speech: 'anime' },
			});
			s.resolve(SetBoxLooks, Component.noop);
		}),
	);
});
