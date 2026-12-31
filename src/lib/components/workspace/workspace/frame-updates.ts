// What the screen shows of the editor, by width.
import { Command } from 'effect/ui';
import { SaveSidePanels } from '#lib/features/settings/client/side-panels.ts';
import type { LeftTab, Selection } from '../selection';
import { canvasPageRef, canvasPanelRef } from '../canvas-refs';
import { WorkspaceDef } from './model';
import { focusOn } from './focus';
import { LeftPanel, ListButton, PanelsToggle } from './refs';
import { isMedium, sidePanelsOf } from './frame';
import { WorkspaceMessage } from './messages';

/** The bottom bar's zoom (#797): steps of 25 %, from 25 % to 200 %. A fit may go smaller. */
const ZOOM = { step: 25, min: 25, max: 200, fitMin: 10 } as const;

/** The next step from `zoom`, in or out, on the 25 % grid, within the bounds. */
export const zoomStep = (zoom: number, direction: 1 | -1) => {
	const next =
		direction === 1
			? Math.floor(zoom / ZOOM.step) * ZOOM.step + ZOOM.step
			: Math.ceil(zoom / ZOOM.step) * ZOOM.step - ZOOM.step;
	return Math.min(ZOOM.max, Math.max(ZOOM.min, next));
};

/**
 * What a new selection opens on a phone (#810). A panel opens its sheet; so does a page, or the
 * cover its Cover and settings, unless chosen from the Pages list, which then closes. A
 * character shows in the Cast list.
 */
export const phoneSheets = (
	model: { readonly list: LeftTab | null; readonly wide: boolean },
	selection: Selection,
) => {
	const fromList = model.list !== null;
	return {
		sheet: selection._tag === 'Panel' || (selection._tag === 'Page' && !fromList),
		list: () => (selection._tag === 'Character' ? ('cast' as const) : null),
		// On a phone one sheet is open at a time, so a new selection closes Cover and settings
		// unless it is the cover itself (#1099). Wide screens keep their sheet as it was.
		details: (open: boolean) => (model.wide ? open : !fromList && selection._tag === 'Cover'),
		draft: () => '',
	};
};

/** What the screen shows of the editor: its panels, tabs and sheets, by width, and the zoom. */
export const frameUpdates = {
	// A pending add is for the tab it switched to: a later visit doesn't open it again (#805).
	PickedTab: WorkspaceDef.update('PickedTab', ($, { tab }) => $.evolve({ tab, add: () => null })),
	// Closing the sheet keeps the selection, and focus goes back to it on the canvas: its link
	// there was drawn anew as it was chosen, so the Dialog can't find it.
	ClosedSheet: WorkspaceDef.update('ClosedSheet', ($) => {
		const { selection } = $.props;
		const closed = $.evolve({ sheet: false });
		if (selection._tag === 'Panel') {
			return closed.run(focusOn(canvasPanelRef(selection.panelId)));
		}
		return selection._tag === 'Page' ? closed.run(focusOn(canvasPageRef(selection.page))) : closed;
	}),
	OpenedList: WorkspaceDef.update('OpenedList', ($, { list }) => $.evolve({ list: () => list })),
	ClosedList: WorkspaceDef.update('ClosedList', ($) => {
		const { list } = $.model;
		const closed = $.evolve({ list: () => null, add: () => null });
		return list === null ? closed : closed.run(focusOn(ListButton[list]));
	}),
	// Shown at once; the stored choice follows for the next visit, and a failed write only
	// leaves it unstored.
	ToggledSidePanels: WorkspaceDef.update('ToggledSidePanels', ($) => {
		// On a medium screen the panels open over the canvas, with focus in the left one, and
		// the stored choice is for wide screens (#811).
		if (isMedium($.model)) {
			return $.model.over === 'both'
				? $.evolve({ over: () => null })
				: $.evolve({ over: () => 'both' as const }).run(focusOn(LeftPanel));
		}
		const sidePanels =
			sidePanelsOf($.model.sidePanels, $.queries.sidePanels) === 'hidden' ? 'shown' : 'hidden';
		// The toggle is drawn somewhere else once they hide or show, so focus follows it (#979).
		return $.evolve({ sidePanels: () => sidePanels }).run(
			SaveSidePanels.make({ sidePanels }).pipe(Command.as(WorkspaceMessage.SavedSidePanels())),
			focusOn(PanelsToggle),
		);
	}),
	SavedSidePanels: WorkspaceDef.update('SavedSidePanels', ($) => $.model),
	ChangedWide: WorkspaceDef.update('ChangedWide', ($, { wide }) =>
		$.evolve({ wide, measured: true }),
	),
	ChangedLarge: WorkspaceDef.update('ChangedLarge', ($, { large }) =>
		$.evolve({ large, over: () => null }),
	),
	// Focus goes back to what opened them: the toggle, or the selection on the canvas.
	ClosedOver: WorkspaceDef.update('ClosedOver', ($) => {
		const closed = $.evolve({ over: () => null });
		if ($.model.over === 'both') {
			return closed.run(focusOn(PanelsToggle));
		}
		const { selection } = $.props;
		return selection._tag === 'Panel'
			? closed.run(focusOn(canvasPanelRef(selection.panelId)))
			: closed;
	}),
	PressedZoomIn: WorkspaceDef.update('PressedZoomIn', ($) =>
		$.evolve({ zoom: zoomStep($.model.zoom, 1) }),
	),
	PressedZoomOut: WorkspaceDef.update('PressedZoomOut', ($) =>
		$.evolve({ zoom: zoomStep($.model.zoom, -1) }),
	),
	// The canvas measures the comic, and answers with the zoom that fits it.
	PressedZoomFit: WorkspaceDef.update('PressedZoomFit', ($) => $.evolve({ fit: $.model.fit + 1 })),
	FittedCanvas: WorkspaceDef.update('FittedCanvas', ($, { zoom }) =>
		$.evolve({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.fitMin, zoom)) }),
	),
	ShowedBarTip: WorkspaceDef.update('ShowedBarTip', ($, { tip }) =>
		$.evolve({ barTip: () => tip }),
	),
	CameNear: WorkspaceDef.update('CameNear', ($, { page }) =>
		$.model.near.includes(page) ? $.model : $.evolve({ near: (near) => [...near, page] }),
	),
};
