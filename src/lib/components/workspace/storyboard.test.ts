import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component, Router } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { AddPage, DeletePage, MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { PagesFailure } from '#lib/features/pages/contracts/pages.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { pagesOf, placeOf } from '#lib/features/comics/client/comic-pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { FocusAddButton, StoryboardMessage, StoryboardNoDeps } from './storyboard';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const english = { locale: 'en', theme: 'system' } as const;
/** A new panel's id, which its address needs to be. */
const NEW_ID = '00000000-0000-4000-8000-000000000001';

const make = (shown: Comic = comic as Comic) =>
	Story.make(StoryboardNoDeps, {
		comic: shown,
		selection: { _tag: 'Cover' },
		drawing: null,
		focus: null,
		add: null,
		deletePage: null,
	}).pipe(Effect.map((s) => s.shared(PreferencesNoDeps, english)));

describe('Storyboard', () => {
	it.effect('REQ-445-2: the instruction goes with the request, once, at its place', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'The cat steals the map' }))
				.send(StoryboardMessage.SubmittedAdd())
				.expectExact(CreatePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				index: 1,
				instruction: 'The cat steals the map',
			});
			// REQ-032: while it runs, the buttons open nothing and a repeat sends nothing.
			s.keepPending(CreatePanel)
				.send(StoryboardMessage.OpenedAdd({ index: 0 }))
				.send(StoryboardMessage.SubmittedAdd());
			assert.isNull(s.model.adding);
			assert.strictEqual(s.pending.length, 1);
			// The new panel is selected, then focused (#805).
			s.resolve(CreatePanel, { panelId: NEW_ID })
				.resolve(Router.Push, 'navigated')
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('REQ-449-3: Close after a failure opens the popup again with the instruction', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'Again' }))
				.send(StoryboardMessage.SubmittedAdd())
				.fail(CreatePanel, new GenerationFailure({ reason: 'provider', details: null }));
			assert.strictEqual(s.model.request?.failure?.reason, 'provider');
			s.send(StoryboardMessage.ClosedFailure()).expectExact();
			assert.deepStrictEqual(s.model.adding, { index: 1, instruction: 'Again', empty: false });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('REQ-445-6: a new popup starts empty', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'Kept?' }))
				.send(StoryboardMessage.ClosedAdd())
				.send(StoryboardMessage.OpenedAdd({ index: 2 }));
			assert.deepStrictEqual(s.model.adding, { index: 2, instruction: '', empty: false });
		}),
	);

	it.effect(
		"Cancel stops the request and gives focus back to the bottom bar's Add panel (#805)",
		() =>
			Effect.gen(function* () {
				const s = yield* make();
				s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
					.send(StoryboardMessage.SubmittedAdd())
					.keepPending(CreatePanel)
					.send(StoryboardMessage.Cancelled());
				assert.isNull(s.model.request);
				s.resolve(FocusAddButton, Component.noop);
			}),
	);

	it.effect('REQ-593-3: a picked place moves the panel once, then focus follows it', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[0]?.id ?? '';
			s.send(StoryboardMessage.OpenedMove({ panelId }))
				.send(StoryboardMessage.PickedMove({ panelId, value: '2:0' }))
				.expectExact(MovePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId,
				move: { _tag: 'Place', to: { page: 2, slot: 0 } },
			});
			assert.isNull(s.model.moveFor);
			// REQ-032: while it is written, another pick sends nothing.
			s.keepPending(MovePanel).send(StoryboardMessage.PickedMove({ panelId, value: '1:tray' }));
			assert.strictEqual(s.pending.length, 1);
			s.resolve(MovePanel, Component.noop).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.isFalse(s.model.pagesBusy);
		}),
	);

	it.effect('REQ-593-5: a tray is a place too, and a value it never offers moves nothing', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[2]?.id ?? '';
			s.send(StoryboardMessage.PickedMove({ panelId, value: '0:tray' })).expectExact(MovePanel);
			assert.deepStrictEqual((s.pending[0]?.command.args as { move: unknown } | undefined)?.move, {
				_tag: 'Place',
				to: { page: 0, slot: null },
			});
			s.fail(MovePanel, new PagesFailure());
			assert.isTrue(s.model.pagesFailed);
			s.send(StoryboardMessage.PickedMove({ panelId, value: 'page one' }));
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('REQ-593-7: Add page adds one page', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.PressedAddPage()).expectExact(AddPage);
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: comic?.id });
			s.resolve(AddPage, Component.noop);
			assert.isFalse(s.model.pagesBusy);
		}),
	);

	it.effect('REQ-593-8: Delete page asks first, then deletes and focus goes to Add page', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.AskedDeletePage({ page: 2 }));
			assert.strictEqual(s.model.deletingPage, 2);
			s.send(StoryboardMessage.ConfirmedDeletePage()).expectExact(DeletePage);
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: comic?.id, page: 2 });
			s.resolve(DeletePage, Component.noop).resolve(HtmlCommand.Focus, {
				found: true,
			});
			assert.isNull(s.model.deletingPage);
		}),
	);

	it.effect('REQ-593-8: a page page mode asked to delete goes, and focus goes to Add page', () =>
		Effect.gen(function* () {
			// The comic with an empty page after its last.
			const pages = [
				...((comic as Comic).pages ?? []),
				{ layout: 'one' as const, slots: [null], side: [] },
			];
			const s = yield* make({ ...(comic as Comic), pages });
			s.send(StoryboardMessage.ArrivedToDelete({ page: pages.length })).expectExact(
				Router.Replace,
				DeletePage,
			);
			assert.deepStrictEqual(s.pending[1]?.command.args, {
				comicId: comic?.id,
				page: pages.length - 1,
			});
			s.resolve(Router.Replace, 'navigated')
				.resolve(DeletePage, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.deletingPage);
		}),
	);

	it.effect('REQ-593-8: a page that holds panels is never deleted from the address', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.ArrivedToDelete({ page: 1 }))
				.expectExact(Router.Replace)
				.resolve(Router.Replace, 'navigated');
			assert.isNull(s.model.deletingPage);
		}),
	);

	it.effect('REQ-593-8: Cancel deletes nothing and sends focus back to the button', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.AskedDeletePage({ page: 1 }))
				.send(StoryboardMessage.CancelledDeletePage())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.deletingPage);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect(
		'REQ-524-2, REQ-524-3: a written comic adds the scene as typed, never an empty one',
		() =>
			Effect.gen(function* () {
				const written: Comic = { ...(comic as Comic), written: true };
				const s = yield* make(written);
				s.send(StoryboardMessage.OpenedAdd({ index: 0 }))
					.send(StoryboardMessage.ChangedInstruction({ text: '  ' }))
					.send(StoryboardMessage.SubmittedAdd())
					.expectExact();
				assert.isTrue(s.model.adding?.empty);
				s.send(StoryboardMessage.ChangedInstruction({ text: ' Mira unfolds a map ' }))
					.send(StoryboardMessage.SubmittedAdd())
					.expectExact(AddWrittenPanel);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: written.id,
					index: 0,
					scene: 'Mira unfolds a map',
				});
				assert.isNull(s.model.adding);
				s.resolve(AddWrittenPanel, NEW_ID)
					.resolve(Router.Push, 'navigated')
					.resolve(HtmlCommand.Focus, { found: true });
			}),
	);

	it.effect('REQ-713-1: a drag that moves over a slot drops the panel there, once', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[0]?.id ?? '';
			s.send(StoryboardMessage.ChangedWide({ wide: true }))
				.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.ReleasedPointer())
				.expectExact(MovePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId,
				move: { _tag: 'Place', to: { page: 2, slot: 0 } },
			});
			assert.isNull(s.model.drag);
			// REQ-032: while it is written, a further drop sends nothing.
			s.keepPending(MovePanel)
				.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 1, slot: null } }))
				.send(StoryboardMessage.ReleasedPointer());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(MovePanel, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.pagesBusy);
		}),
	);

	it.effect('REQ-713-2: a press that never moves, or ends off every place, moves nothing', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[0]?.id ?? '';
			s.send(StoryboardMessage.ChangedWide({ wide: true }))
				.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.ReleasedPointer())
				.expectExact();
			assert.isNull(s.model.drag);
			s.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.LeftPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.ReleasedPointer())
				.expectExact();
			assert.isNull(s.model.drag);
		}),
	);

	it.effect('REQ-713-3: a drop on the slot or tray the panel is in changes nothing', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[0]?.id ?? '';
			const here = placeOf(pagesOf(comic as Comic), panelId);
			s.send(StoryboardMessage.ChangedWide({ wide: true }))
				.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: here ?? { page: 0, slot: 0 } }));
			assert.isNull(s.model.drag?.over);
			s.send(StoryboardMessage.ReleasedPointer()).expectExact();
		}),
	);

	it.effect('REQ-713-7: on a narrow screen a press moves nothing, and widening drags nothing', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = comic?.panels[0]?.id ?? '';
			s.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.ReleasedPointer())
				.expectExact();
			assert.isNull(s.model.drag);
			// A drag under way ends when the window goes narrow.
			s.send(StoryboardMessage.ChangedWide({ wide: true }))
				.send(StoryboardMessage.PressedThumb({ panelId, x: 10, y: 10 }))
				.send(StoryboardMessage.MovedPointer({ x: 30, y: 10 }))
				.send(StoryboardMessage.EnteredPlace({ place: { page: 2, slot: 0 } }))
				.send(StoryboardMessage.ChangedWide({ wide: false }));
			assert.isNull(s.model.drag);
			s.send(StoryboardMessage.ReleasedPointer()).expectExact();
		}),
	);
});
