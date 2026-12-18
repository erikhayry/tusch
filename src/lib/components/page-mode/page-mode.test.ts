import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component, Router } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Story } from 'effect/ui/testing';
import { HtmlCommand } from 'effect/ui/html';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { MovePanel, SetPageLayout } from '#lib/features/pages/client/page-commands.ts';
import { AddWrittenPanel } from '#lib/features/panels/client/add-written-panel.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import { PagesFailure } from '#lib/features/pages/contracts/pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PageModeEvents, PageModeMessage, PageModeNoDeps } from './page-mode';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

const make = () =>
	Story.make(PageModeNoDeps, { title: 'Comic', comic: comic as Comic, page: 1, drawing: null });

/** The comic with page 1 holding its first panel and an empty slot. */
const [first, second] = (comic as Comic).panels;
const withEmptySlot = (written = false): Comic => ({
	...(comic as Comic),
	...(written ? { written: true } : {}),
	pages: [
		{ layout: 'two-side-by-side', slots: [first?.id ?? '', null], side: [] },
		...(comic as Comic).panels
			.slice(1)
			.map(({ id }) => ({ layout: 'one' as const, slots: [id], side: [] })),
	],
});
const makeOn = (shown: Comic) =>
	Story.make(PageModeNoDeps, { title: 'Comic', comic: shown, page: 1, drawing: null });

const attempt = { _tag: 'Navigate', href: '/comic/elsewhere', replace: false } as const;

describe('PageMode', () => {
	it.effect('REQ-594-3: a picked layout waits for Save, which writes it once', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PageModeMessage.PickedLayout({ value: ['two-side-by-side'] })).expectExact();
			assert.strictEqual(s.model.draft, 'two-side-by-side');
			s.send(PageModeMessage.PressedSave()).expectExact(SetPageLayout);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				page: 0,
				layout: 'two-side-by-side',
			});
			// REQ-032: while it is written, another Save sends nothing.
			s.keepPending(SetPageLayout).send(PageModeMessage.PressedSave());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SetPageLayout, Component.noop);
			assert.isNull(s.model.draft);
			assert.isFalse(s.model.busy);
		}),
	);

	it.effect('REQ-594-3: Discard goes back to the saved layout, and a failed save says so', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PageModeMessage.PickedLayout({ value: ['four-grid'] }))
				.send(PageModeMessage.PressedDiscard())
				.expectExact();
			assert.isNull(s.model.draft);
			// The saved layout again, or the pressed one released, leaves nothing to save.
			s.send(PageModeMessage.PickedLayout({ value: ['one'] }))
				.send(PageModeMessage.PickedLayout({ value: [] }))
				.send(PageModeMessage.PressedSave())
				.expectExact();
			assert.isNull(s.model.draft);
			s.send(PageModeMessage.PickedLayout({ value: ['four-grid'] }))
				.send(PageModeMessage.PressedSave())
				.fail(SetPageLayout, new PagesFailure());
			assert.strictEqual(s.model.failed, 'layout');
			assert.strictEqual(s.model.draft, 'four-grid');
		}),
	);

	it.effect('leaving with the layout unsaved saves it or drops it, then goes on', () =>
		Effect.gen(function* () {
			const saving = yield* make();
			saving
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.SavedAndLeft())
				.expectExact(SetPageLayout)
				.resolve(SetPageLayout, Component.noop)
				.expectExact(Router.Retry);
			assert.deepStrictEqual(saving.pending[0]?.command.args, { attempt });
			saving.resolve(Router.Retry, 'navigated');
			assert.isNull(saving.model.draft);

			const dropping = yield* make();
			dropping
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.DiscardedAndLeft())
				.expectExact(Router.Retry)
				.resolve(Router.Retry, 'navigated');
			assert.isNull(dropping.model.draft);

			const staying = yield* make();
			staying
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.Stayed())
				.expectExact();
			assert.strictEqual(staying.model.draft, 'two-stacked');
			assert.isNull(staying.model.leaving);
		}),
	);

	it.effect('REQ-720-1: a box edits its text in place, written once; an empty one is refused', () =>
		Effect.gen(function* () {
			const s = yield* make();
			const panelId = first?.id ?? '';
			s.send(PageModeMessage.StartedBoxEdit({ panelId, kind: 'caption', index: 0 }))
				.expectExact(HtmlCommand.Focus)
				.emitted(PageModeEvents.Picked({ panelId }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.selected, panelId);
			assert.strictEqual(s.model.boxEdit?.text, first?.captions[0]);
			s.send(PageModeMessage.ChangedBoxEdit({ text: '  ' }))
				.send(PageModeMessage.SubmittedBoxEdit())
				.expectExact();
			assert.isTrue(s.model.boxEdit?.empty);
			s.send(PageModeMessage.ChangedBoxEdit({ text: ' The harbour wakes. ' }))
				.send(PageModeMessage.SubmittedBoxEdit())
				.expectExact(ChangePanelText);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId,
				change: { _tag: 'Edit', kind: 'caption', index: 0, text: 'The harbour wakes.' },
			});
			// REQ-032: a second Enter while it is written sends nothing.
			s.keepPending(ChangePanelText).send(PageModeMessage.SubmittedBoxEdit());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(ChangePanelText, Component.noop)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.boxEdit);
			assert.isFalse(s.model.busy);
		}),
	);

	it.effect('REQ-720-4: "Add panel here" writes the panel into its slot, one at a time', () =>
		Effect.gen(function* () {
			const s = yield* makeOn(withEmptySlot());
			s.send(PageModeMessage.OpenedAddHere({ slot: 1 }))
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			s.send(PageModeMessage.ChangedAddHere({ text: 'A gull lands' }))
				.send(PageModeMessage.SubmittedAddHere())
				.expectExact(CreatePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				index: 1,
				instruction: 'A gull lands',
				place: { page: 0, slot: 1 },
			});
			// While it is written, the slots open nothing and a second submit sends nothing.
			s.keepPending(CreatePanel)
				.send(PageModeMessage.OpenedAddHere({ slot: 1 }))
				.send(PageModeMessage.SubmittedAddHere());
			assert.strictEqual(s.pending.length, 1);
			assert.isNull(s.model.adding);
			s.resolve(CreatePanel, { panelId: 'new' })
				.expectExact(HtmlCommand.Focus)
				.emitted(PageModeEvents.Picked({ panelId: 'new' }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.selected, 'new');
			assert.isNull(s.model.request);
		}),
	);

	it.effect('REQ-720-4: a failed panel offers its form again, with what was asked', () =>
		Effect.gen(function* () {
			const s = yield* makeOn(withEmptySlot());
			s.send(PageModeMessage.OpenedAddHere({ slot: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PageModeMessage.ChangedAddHere({ text: 'A gull lands' }))
				.send(PageModeMessage.SubmittedAddHere())
				.fail(CreatePanel, new GenerationFailure({ reason: 'provider', details: null }));
			assert.strictEqual(s.model.request?.failure?.reason, 'provider');
			s.send(PageModeMessage.ClosedFailure())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.adding, {
				slot: 1,
				instruction: 'A gull lands',
				empty: false,
			});
		}),
	);

	it.effect('REQ-524-2: in a comic I wrote, the slot takes the scene I write, with no AI', () =>
		Effect.gen(function* () {
			const s = yield* makeOn(withEmptySlot(true));
			s.send(PageModeMessage.OpenedAddHere({ slot: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PageModeMessage.SubmittedAddHere())
				.expectExact();
			assert.isTrue(s.model.adding?.empty);
			s.send(PageModeMessage.ChangedAddHere({ text: 'A map on the table' }))
				.send(PageModeMessage.SubmittedAddHere())
				.expectExact(AddWrittenPanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				index: 1,
				scene: 'A map on the table',
				place: { page: 0, slot: 1 },
			});
			s.resolve(AddWrittenPanel, 'written')
				.expectExact(HtmlCommand.Focus)
				.emitted(PageModeEvents.Picked({ panelId: 'written' }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.selected, 'written');
		}),
	);

	it.effect('REQ-720-5: "Move a panel here" moves the picked panel into the slot', () =>
		Effect.gen(function* () {
			const s = yield* makeOn(withEmptySlot());
			const panelId = second?.id ?? '';
			s.send(PageModeMessage.OpenedMoveHere({ slot: 1 }))
				.send(PageModeMessage.PickedMoveHere({ slot: 1, panelId }))
				.expectExact(MovePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId,
				to: { page: 0, slot: 1 },
			});
			assert.isNull(s.model.moveHere);
			s.resolve(MovePanel, Component.noop)
				.expectExact(HtmlCommand.Focus)
				.emitted(PageModeEvents.Picked({ panelId }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.selected, panelId);
		}),
	);

	describe('Delete page and the narrow sheet (#721)', () => {
		/** The comic with an empty page after its last, which page mode has open. */
		const withEmptyPage: Comic = {
			...(comic as Comic),
			pages: [...((comic as Comic).pages ?? []), { layout: 'one', slots: [null], side: [] }],
		};
		const emptyPage = withEmptyPage.pages?.length ?? 0;
		const onEmptyPage = () =>
			Story.make(PageModeNoDeps, {
				title: 'Comic',
				comic: withEmptyPage,
				page: emptyPage,
				drawing: null,
			});

		it.effect('REQ-593-8: a page that holds panels is not asked about', () =>
			Effect.gen(function* () {
				const s = yield* make();
				s.send(PageModeMessage.AskedDeletePage()).expectExact();
				assert.isFalse(s.model.deletingPage);
			}),
		);

		it.effect('REQ-593-8: Delete page asks first, then leaves the address for the storyboard', () =>
			Effect.gen(function* () {
				const s = yield* onEmptyPage();
				s.send(PageModeMessage.AskedDeletePage()).expectExact();
				assert.isTrue(s.model.deletingPage);
				s.send(PageModeMessage.ConfirmedDeletePage()).expectExact(Router.Push);
				assert.isFalse(s.model.deletingPage);
				assert.deepStrictEqual(JSON.parse(JSON.stringify(s.pending[0]?.command.args)).route, {
					_tag: 'Comic',
					params: { comicId: comic?.id },
					search: { deletePage: emptyPage },
				});
				s.resolve(Router.Push, 'navigated');
				// A second confirm, after the dialog closed, sends nothing (REQ-032).
				s.send(PageModeMessage.ConfirmedDeletePage()).expectExact();
			}),
		);

		it.effect('REQ-593-8: Cancel deletes nothing and gives focus back to Delete page', () =>
			Effect.gen(function* () {
				const s = yield* onEmptyPage();
				s.send(PageModeMessage.AskedDeletePage())
					.send(PageModeMessage.CancelledDeletePage())
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isFalse(s.model.deletingPage);
			}),
		);

		it.effect('closing the sheet puts the panel down and gives focus back to it', () =>
			Effect.gen(function* () {
				const s = yield* make();
				// The App holds the picked panel's image, so it hears of each pick (#738).
				s.send(PageModeMessage.Selected({ value: [first?.id ?? ''] })).emitted(
					PageModeEvents.Picked({ panelId: first?.id ?? '' }),
				);
				assert.strictEqual(s.model.selected, first?.id);
				s.send(PageModeMessage.ClosedInspector())
					.expectExact(HtmlCommand.Focus)
					.emitted(PageModeEvents.Picked({ panelId: null }))
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isNull(s.model.selected);
			}),
		);
	});
});
