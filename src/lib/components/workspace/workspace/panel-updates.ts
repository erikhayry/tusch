// The selected panel: drawing it, adding one, deleting it.
import { Command, Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { DeletePanel } from '#lib/features/panels/client/delete-panel.ts';
import { indexAt } from '#lib/features/comics/client/comic-pages.ts';
import type { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { panelPlace, type Selection } from '../selection';
import { WorkspaceDef, type WorkspaceModel } from './model';
import { WorkspaceEvents, WorkspaceMessage } from './messages';
import { DeletePanelButton } from './refs';
import { Navigation } from './title-updates';
import { selectedSlot } from './canvas-stage';

/** Twice `--duration-ink`, then the sound effect's `--duration-snap`. */
export const INK_SHOWN = '2300 millis';

/** Changes to the pages are redrawn before focus moves to the moved panel. */
export const REDRAWN = '10 seconds';

/**
 * Opens the storyboard's add box for `target`. The Pages list holds the request's card, so it is
 * the tab shown; on a phone the list opens, with the box in it (#810).
 */
const openAddBox = (
	model: { readonly wide: boolean },
	target: { readonly index: number; readonly place?: typeof PanelPlaceSchema.Type },
) => ({
	tab: 'pages' as const,
	list: (list: (typeof WorkspaceModel.Type)['list']) => (model.wide ? list : ('pages' as const)),
	add: (previous: (typeof WorkspaceModel.Type)['add']) => ({
		...target,
		seq: (previous?.seq ?? 0) + 1,
	}),
});

/**
 * Where "Add panel" puts the new panel with no slot selected (#805): after the selected panel,
 * after the selected page's last panel, or first, as with the cover or nothing selected. A panel
 * out of the comic has no place in its order, so it adds first too.
 */
const addIndex = (comic: Comic, selection: Selection) => {
	if (selection._tag === 'Panel') {
		return panelPlace(comic, selection.panelId)?.number ?? 0;
	}
	return selection._tag === 'Page' ? indexAt(comic, { page: selection.page - 1, slot: null }) : 0;
};

/** The selected panel: drawing it, adding one, deleting it. */
export const panelUpdates = {
	ChangedDraft: WorkspaceDef.update('ChangedDraft', ($, { text }) =>
		$.evolve({ draft: () => text }),
	),
	// The Redraw box opens with what was typed, and the sheet's field empties (#810).
	PressedRedraw: WorkspaceDef.update('PressedRedraw', ($) =>
		$.evolve({ draft: () => '' }).emit(
			WorkspaceEvents.AskedDraw({ instructions: $.model.draft.trim() }),
		),
	),
	ShowedDeleteTip: WorkspaceDef.update('ShowedDeleteTip', ($, { open }) =>
		$.evolve({ deleteTip: open }),
	),
	AskedDeletePanel: WorkspaceDef.update('AskedDeletePanel', ($) => {
		const { selection } = $.props;
		return selection._tag === 'Panel'
			? $.evolve({ deleting: () => selection.panelId, deleteFailed: () => false })
			: $.model;
	}),
	CancelledDeletePanel: WorkspaceDef.update('CancelledDeletePanel', ($) =>
		$.evolve({ deleting: () => null }).run(
			HtmlCommand.focus(DeletePanelButton, () => Component.noop),
		),
	),
	/**
	 * The stage moves first, to the panel before it, else the one after, else the cover; then
	 * the panel goes. Deleting first would leave the address naming a panel that is gone.
	 */
	ConfirmedDeletePanel: WorkspaceDef.update('ConfirmedDeletePanel', ($) => {
		const { comic } = $.props;
		const panelId = $.model.deleting;
		const place = panelId === null ? null : panelPlace(comic, panelId);
		if (panelId === null || place === null) {
			return $.evolve({ deleting: () => null });
		}
		const opens = place.previous ?? place.next;
		// Focus goes to the panel that takes its number, else the one before (REQ-225-4).
		const focus = (place.next ?? place.previous)?.id ?? 'cover';
		const move = opens
			? Navigation.Panel.push({ params: { comicId: comic.id, panelId: opens.id } })
			: Navigation.Comic.push({ params: { comicId: comic.id } });
		return $.evolve({ deleting: () => null }).run(
			move.pipe(Command.as(WorkspaceMessage.MovedAway({ panelId, focus }))),
		);
	}),
	MovedAway: WorkspaceDef.update('MovedAway', ($, { panelId, focus }) =>
		$.run(
			DeletePanel.make({ comicId: $.props.comic.id, panelId }).pipe(
				Command.match({
					onSuccess: () => WorkspaceMessage.DeletedPanel({ focus }),
					onFailure: () => WorkspaceMessage.FailedDeletePanel(),
				}),
				Command.afterRefetch('10 seconds'),
			),
		),
	),
	DeletedPanel: WorkspaceDef.update('DeletedPanel', ($, { focus }) =>
		$.evolve({
			focus: (previous) => ({ target: focus, seq: (previous?.seq ?? 0) + 1 }),
		}),
	),
	FailedDeletePanel: WorkspaceDef.update('FailedDeletePanel', ($) =>
		$.evolve({ deleteFailed: () => true }),
	),
	// The panel image's controls take focus; the App holds it, so it is asked (#795).
	PressedDraw: WorkspaceDef.update('PressedDraw', ($) =>
		$.emit(WorkspaceEvents.AskedDraw({ instructions: '' })),
	),
	// "Draw" on a panel's sketch (#830): the panel image draws what is selected, so a panel
	// that isn't is selected first, and asked for once it is (ChangedProps).
	PressedSketchDraw: WorkspaceDef.update('PressedSketchDraw', ($, { panelId }) => {
		const { selection, comic } = $.props;
		return selection._tag === 'Panel' && selection.panelId === panelId
			? $.emit(WorkspaceEvents.AskedDraw({ instructions: '' }))
			: $.evolve({ drawNext: () => panelId }).run(
					Navigation.Panel.push({ params: { comicId: comic.id, panelId } }).pipe(Command.asNoop),
				);
	}),
	// The storyboard's add box, for where the selection says the new panel goes (#805). The
	// Pages list holds the request's card, so it is the tab shown.
	PressedAddPanel: WorkspaceDef.update('PressedAddPanel', ($) => {
		const { comic, selection } = $.props;
		const slot = selectedSlot($.model, selection);
		const target = slot
			? { index: indexAt(comic, slot), place: slot }
			: { index: addIndex(comic, selection) };
		return $.evolve(openAddBox($.model, target));
	}),
	AskedAddPanelAt: WorkspaceDef.update('AskedAddPanelAt', ($, { place }) =>
		$.evolve(openAddBox($.model, { index: indexAt($.props.comic, place), place })),
	),
	TickedDrawing: WorkspaceDef.update('TickedDrawing', ($, { elapsed }) =>
		$.evolve({ drawingElapsed: () => elapsed }),
	),
	Inked: WorkspaceDef.update('Inked', ($) =>
		$.evolve({ inking: (inking) => ({ ...inking, inked: null }) }),
	),
};
