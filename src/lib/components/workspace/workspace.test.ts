import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic, RenameComicFailure } from '#lib/features/comics/client/rename-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { MovePanel } from '#lib/features/pages/client/page-commands.ts';
import { PagesFailure } from '#lib/features/pages/contracts/pages.ts';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import { DownloadComic } from '../reader/download-comic';
import { SaveSidePanels } from '#lib/features/settings/client/side-panels.ts';
import type { Selection } from './selection';
import { WorkspaceEvents, WorkspaceMessage } from './workspace/messages';
import { WorkspaceNoDeps } from './workspace';
import { zoomStep } from './workspace/frame-updates';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

const workspace = (selection: Selection = { _tag: 'Cover' }) =>
	Story.make(WorkspaceNoDeps, {
		title: comic.title,
		comic,
		selection,
		importedCopy: false,
		drawing: null,
		imageTab: 'portrait',
		deletePage: null,
	}).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, { locale: 'en', theme: 'system', provider: 'openai', ai: true })
				.loaded('sidePanels', 'shown'),
		),
	);

describe('Workspace', () => {
	it.effect('saves a trimmed title once, on Enter or leaving the field (REQ-398-5, #806)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedTitle({ text: '  Moon landing  ' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.expectExact(RenameComic)
				// Enter also changes the field: the second save while the first runs is ignored.
				.keepPending(RenameComic)
				.send(WorkspaceMessage.SubmittedTitle());
			assert.lengthOf(s.pending, 1);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				title: 'Moon landing',
			});
			s.resolve(RenameComic, Component.noop);
			assert.isNull(s.model.draftTitle);
			assert.isFalse(s.model.renaming);
		}),
	);

	it.effect('refuses an empty title and keeps the old one (REQ-398-4)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedTitle({ text: '   ' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.expectExact();
			assert.strictEqual(s.model.titleError, 'empty');
			// Typing again clears the mark.
			s.send(WorkspaceMessage.ChangedTitle({ text: 'M' }));
			assert.isNull(s.model.titleError);
		}),
	);

	it.effect('Escape puts the title back and saves nothing (#806)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedTitle({ text: 'Draft' }))
				.send(WorkspaceMessage.CancelledTitle())
				// Leaving the field afterwards saves nothing either.
				.send(WorkspaceMessage.SubmittedTitle())
				.expectExact();
			assert.isNull(s.model.draftTitle);
		}),
	);

	it.effect('says so when the title can\u2019t be saved, keeping what was typed', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedTitle({ text: 'Moon landing' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.fail(RenameComic, new RenameComicFailure());
			assert.strictEqual(s.model.titleError, 'notSaved');
			assert.strictEqual(s.model.draftTitle, 'Moon landing');
		}),
	);

	it.effect('REQ-90-1: Export saves the backup and the file to read', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.OpenedShare())
				.send(WorkspaceMessage.PickedShare({ value: 'backup' }))
				.expectExact(ExportComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, { title: comic.title, comic });
			assert.isFalse(s.model.shareOpen);
			s.resolve(ExportComic, Component.noop)
				.send(WorkspaceMessage.PickedShare({ value: 'file' }))
				.expectExact(DownloadComic)
				.resolve(DownloadComic, Component.noop);
		}),
	);

	it.effect('follows the breakpoint, where the canvas replaces the stage (#796)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			assert.isFalse(s.model.wide);
			s.send(WorkspaceMessage.ChangedWide({ wide: true }));
			assert.isTrue(s.model.wide);
			s.send(WorkspaceMessage.ChangedWide({ wide: false }));
			assert.isFalse(s.model.wide);
		}),
	);

	it('zooms in steps of 25 % from 25 % to 200 %, back onto the grid after a fit (#797)', () => {
		assert.deepStrictEqual(
			[100, 175, 200, 43].map((zoom) => zoomStep(zoom, 1)),
			[125, 200, 200, 50],
		);
		assert.deepStrictEqual(
			[100, 50, 25, 43, 10].map((zoom) => zoomStep(zoom, -1)),
			[75, 25, 25, 25, 25],
		);
	});

	it.effect('a press on a canvas panel becomes a drag only after 6 px (#799)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const thirdId = comic.panels[2]?.id ?? '';
			s.send(WorkspaceMessage.ChangedWide({ wide: true }))
				.send(WorkspaceMessage.PressedCanvasPanel({ panelId: thirdId, x: 0, y: 0 }))
				.send(WorkspaceMessage.MovedCanvasPointer({ x: 3, y: 3 }));
			assert.isFalse(s.model.drag?.moved);
			// A drop before the press moved is a click: nothing moves.
			s.send(WorkspaceMessage.EnteredCanvasPlace({ place: { page: 0, slot: 0 } }));
			assert.isNull(s.model.drag?.over);
			s.send(WorkspaceMessage.ReleasedCanvasPointer());
			assert.isNull(s.model.drag);
			assert.lengthOf(s.pending, 0);
		}),
	);

	it.effect('dropping a canvas panel on a slot moves it there, then focuses it (#799)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const thirdId = comic.panels[2]?.id ?? '';
			s.send(WorkspaceMessage.ChangedWide({ wide: true }))
				.send(WorkspaceMessage.PressedCanvasPanel({ panelId: thirdId, x: 0, y: 0 }))
				.send(WorkspaceMessage.MovedCanvasPointer({ x: 10, y: 0 }))
				.send(WorkspaceMessage.EnteredCanvasPlace({ place: { page: 0, slot: 0 } }));
			assert.deepStrictEqual(s.model.drag?.over, { page: 0, slot: 0 });
			s.send(WorkspaceMessage.ReleasedCanvasPointer()).expectExact(MovePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				panelId: thirdId,
				move: { _tag: 'Place', to: { page: 0, slot: 0 } },
			});
			// A second drop while the first is written is ignored (REQ-032).
			s.keepPending(MovePanel).send(
				WorkspaceMessage.PressedCanvasPanel({ panelId: thirdId, x: 0, y: 0 }),
			);
			assert.isNull(s.model.drag);
			// The dropped panel waits unseen while its place is written, then lands (#829).
			assert.deepStrictEqual([s.model.landing, s.model.snapped], [thirdId, null]);
			s.resolve(MovePanel, Component.noop)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual([s.model.landing, s.model.snapped], [null, thirdId]);
			s.send(WorkspaceMessage.SnapFaded());
			assert.isNull(s.model.snapped);
		}),
	);

	it.effect('a drop that fails to save lands nowhere (#829)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const thirdId = comic.panels[2]?.id ?? '';
			s.send(WorkspaceMessage.ChangedWide({ wide: true }))
				.send(WorkspaceMessage.PressedCanvasPanel({ panelId: thirdId, x: 0, y: 0 }))
				.send(WorkspaceMessage.MovedCanvasPointer({ x: 10, y: 0 }))
				.send(WorkspaceMessage.EnteredCanvasPlace({ place: { page: 0, slot: 0 } }))
				.send(WorkspaceMessage.ReleasedCanvasPointer())
				.fail(MovePanel, new PagesFailure());
			assert.deepStrictEqual([s.model.landing, s.model.snapped], [null, null]);
			assert.isTrue(s.model.moveFailed);
		}),
	);

	it.effect(
		'a canvas panel’s own slot is no drop target, and "Not in comic" is its tray (#799)',
		() =>
			Effect.gen(function* () {
				const s = yield* workspace();
				const thirdId = comic.panels[2]?.id ?? '';
				s.send(WorkspaceMessage.ChangedWide({ wide: true }))
					.send(WorkspaceMessage.PressedCanvasPanel({ panelId: thirdId, x: 0, y: 0 }))
					.send(WorkspaceMessage.MovedCanvasPointer({ x: 10, y: 0 }))
					.send(WorkspaceMessage.EnteredCanvasPlace({ place: { page: 2, slot: 0 } }));
				assert.isNull(s.model.drag?.over);
				s.send(WorkspaceMessage.EnteredCanvasPlace({ place: { page: 0, slot: null } }))
					.send(WorkspaceMessage.ReleasedCanvasPointer())
					.expectExact(MovePanel);
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					comicId: comic.id,
					panelId: thirdId,
					move: { _tag: 'Place', to: { page: 2, slot: null } },
				});
				s.resolve(MovePanel, Component.noop)
					.expectExact(HtmlCommand.Focus)
					.resolve(HtmlCommand.Focus, { found: true });
			}),
	);

	it.effect('a caption on the canvas is saved in place, then focus goes back to it (#800)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const panelId = comic.panels[0]?.id ?? '';
			s.send(WorkspaceMessage.StartedBoxEdit({ panelId, kind: 'caption', index: 0 }))
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.boxEdit?.text, comic.panels[0]?.captions[0]);
			s.send(WorkspaceMessage.ChangedBoxEdit({ text: '  The harbour wakes. ' }))
				.send(WorkspaceMessage.SubmittedBoxEdit())
				.expectExact(ChangePanelText);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				panelId,
				change: { _tag: 'Edit', kind: 'caption', index: 0, text: 'The harbour wakes.' },
			});
			// A second save while the first is written is ignored (REQ-032).
			s.keepPending(ChangePanelText).send(WorkspaceMessage.SubmittedBoxEdit());
			s.resolve(ChangePanelText, Component.noop)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.boxEdit);
		}),
	);

	it.effect('an empty caption is refused where it is typed, and Escape puts it back (#800)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const panelId = comic.panels[0]?.id ?? '';
			s.send(WorkspaceMessage.StartedBoxEdit({ panelId, kind: 'caption', index: 0 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ChangedBoxEdit({ text: '   ' }))
				.send(WorkspaceMessage.SubmittedBoxEdit());
			assert.isTrue(s.model.boxEdit?.empty);
			assert.lengthOf(s.pending, 0);
			s.send(WorkspaceMessage.CancelledBoxEdit())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.boxEdit);
		}),
	);

	it.effect('minus and plus zoom the canvas, and the percentage fits it (#797)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.PressedZoomIn());
			assert.strictEqual(s.model.zoom, 125);
			s.send(WorkspaceMessage.PressedZoomOut()).send(WorkspaceMessage.PressedZoomOut());
			assert.strictEqual(s.model.zoom, 75);
			// The percentage asks the canvas to measure; its answer is the zoom, within bounds.
			s.send(WorkspaceMessage.PressedZoomFit());
			assert.strictEqual(s.model.fit, 1);
			s.send(WorkspaceMessage.FittedCanvas({ zoom: 4 }));
			assert.strictEqual(s.model.zoom, 10);
			s.send(WorkspaceMessage.FittedCanvas({ zoom: 900 }));
			assert.strictEqual(s.model.zoom, 200);
		}),
	);

	it.effect('draws a page\u2019s pictures once it comes near the view, once (REQ-039, #797)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.CameNear({ page: 3 }))
				.send(WorkspaceMessage.CameNear({ page: 1 }))
				.send(WorkspaceMessage.CameNear({ page: 3 }));
			assert.deepStrictEqual(s.model.near, [3, 1]);
		}),
	);

	it.effect('Draw asks the App to focus the panel image (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace({ _tag: 'Panel', panelId: comic.panels[0]?.id ?? '' });
			s.send(WorkspaceMessage.PressedDraw()).emitted(
				WorkspaceEvents.AskedDraw({ instructions: '' }),
			);
		}),
	);

	it.effect('Add panel opens the storyboard popup after the selected panel (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace({ _tag: 'Panel', panelId: comic.panels[0]?.id ?? '' });
			s.send(WorkspaceMessage.PressedAddPanel()).send(WorkspaceMessage.PressedAddPanel());
			assert.deepStrictEqual(s.model.add, { index: 1, seq: 2 });
			assert.strictEqual(s.model.tab, 'pages');
		}),
	);

	it.effect('Add panel with the cover selected adds first (#805)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.PressedAddPanel());
			assert.deepStrictEqual(s.model.add, { index: 0, seq: 1 });
		}),
	);

	it.effect('Add panel fills the selected empty slot, which a second press unselects (#805)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			const place = { page: 0, slot: 1 };
			s.send(WorkspaceMessage.PressedSlot({ place })).send(WorkspaceMessage.PressedAddPanel());
			assert.deepStrictEqual(s.model.add, { index: 1, place, seq: 1 });
			s.send(WorkspaceMessage.PressedSlot({ place }));
			assert.isNull(s.model.slot);
		}),
	);

	it.effect('on a medium screen the side panels open over the canvas, unstored (#811)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedWide({ wide: true }))
				.send(WorkspaceMessage.ChangedLarge({ large: false }))
				.send(WorkspaceMessage.ToggledSidePanels())
				.expectExact(HtmlCommand.Focus);
			assert.strictEqual(s.model.over, 'both');
			assert.isNull(s.model.sidePanels);
			// Escape closes them, and focus goes back to the toggle.
			s.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ClosedOver())
				.expectExact(HtmlCommand.Focus);
			assert.isNull(s.model.over);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('on a medium screen a new selection opens the right panel over the canvas (#811)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ChangedWide({ wide: true })).send(
				WorkspaceMessage.ChangedLarge({ large: false }),
			);
			const [first] = comic.panels;
			s.props({
				title: comic.title,
				comic,
				selection: { _tag: 'Panel', panelId: first?.id ?? '' },
				importedCopy: false,
				drawing: null,
				imageTab: 'portrait',
				deletePage: null,
			});
			assert.strictEqual(s.model.over, 'right');
			// From about 80em the panels sit beside the canvas again.
			s.send(WorkspaceMessage.ChangedLarge({ large: true }));
			assert.isNull(s.model.over);
		}),
	);

	it.effect('hiding the side panels shows at once and is stored, and shows them again (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			// Focus follows the toggle, which is drawn in the bottom bar while they are hidden (#979).
			s.send(WorkspaceMessage.ToggledSidePanels()).expectExact(SaveSidePanels, HtmlCommand.Focus);
			assert.strictEqual(s.model.sidePanels, 'hidden');
			assert.deepStrictEqual(s.pending[0]?.command.args, { sidePanels: 'hidden' });
			s.resolve(SaveSidePanels, undefined)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ToggledSidePanels())
				.expectExact(SaveSidePanels, HtmlCommand.Focus);
			assert.strictEqual(s.model.sidePanels, 'shown');
			s.resolve(SaveSidePanels, undefined).resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});
