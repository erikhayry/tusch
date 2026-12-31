// What the parts of the workspace's view share: what is selected, and what the screen has room for.
import { AsyncResult } from 'effect/reactivity';
import type { SidePanels } from '#lib/features/settings/contracts/side-panels.ts';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, isPanelsComic } from '#lib/types/comic.ts';
import { type LeftTab, panelPlace } from '../selection';
import { hasShownPicture } from '../panel-image/drawing';
import { WorkspaceDef, type WorkspaceModel } from './model';

/** A list's name: a Panels comic's first one lists its panels, not pages (#896). */
export const listName = (comic: Comic, list: LeftTab) => {
	if (list === 'cast') {
		return m.inspectorCast();
	}
	return isPanelsComic(comic) ? m.panelsTab() : m.pagesTab();
};

/** Between a phone and about 80em, where the side panels open over the canvas (#811). */
export const isMedium = (model: { readonly wide: boolean; readonly large: boolean }) =>
	model.wide && !model.large;

/** The side panels shown: as toggled here, else as stored, else shown. */
export const sidePanelsOf = (
	toggled: SidePanels | null,
	stored: AsyncResult.AsyncResult<SidePanels, unknown>,
): SidePanels => toggled ?? (AsyncResult.isSuccess(stored) ? stored.value : 'shown');

/**
 * What the bottom bar's Draw or Redraw opens the Redraw box for: the panel or the cover.
 * Nothing while AI is switched off (#1028): the panel's picture is then uploaded.
 */
const drawnOf = (ai: boolean, panel: boolean, cover: boolean): 'panel' | 'cover' | null => {
	if (!ai) {
		return null;
	}
	if (panel) {
		return 'panel';
	}
	return cover ? 'cover' : null;
};

/** What the parts of the view share: what is selected, and what the screen has room for. */
export const frameOf = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type) => {
	const { comic, selection, imageTab } = h.props;
	const { ai } = h.reads.preferences;
	// Between a phone and about 80em the side panels open over the canvas (#811).
	const medium = isMedium(model);
	const phone = model.measured && !model.wide;
	// The side panels' toggle, at the top of the left panel, or beside the title while they are
	// hidden (#900). A phone has none. On a medium screen it says what it does with the panels
	// over the canvas (#811). An icon, named in a tooltip.
	const overCanvas: SidePanels = model.over === 'both' ? 'shown' : 'hidden';
	const sidePanels = medium ? overCanvas : sidePanelsOf(model.sidePanels, h.queries.sidePanels);
	const toggleName = sidePanels === 'hidden' ? m.showSidePanels() : m.hideSidePanels();
	// Hidden on a large screen, nothing of the side panels shows, their headers neither; the
	// toggle is then last in the bottom bar (#979). A medium screen keeps its title bar.
	const panelsGone = !phone && !medium && sidePanels === 'hidden';
	const character =
		selection._tag === 'Character'
			? comic.characters.find(({ id }) => id === selection.characterId)
			: undefined;
	const panel =
		selection._tag === 'Panel'
			? comic.panels.find(({ id }) => id === selection.panelId)
			: undefined;

	const shown = panel ? panelPlace(comic, panel.id) : null;
	const drawn = drawnOf(ai, panel !== undefined, selection._tag === 'Cover');
	// The label says Redraw only over the picture there is: a panel's, as its tab shows it (#1059).
	const drawnPicture = panel
		? hasShownPicture(comic, panel.image, imageTab)
		: comic.cover !== undefined;
	const selectedPage = selection._tag === 'Page' ? selection.page : null;
	// On a wide screen the cover's right panel holds Cover and settings; else the Pages tab does.
	const detailsInRight = model.wide && selection._tag === 'Cover' && comic.layout !== 'strip';
	const currentId = selection._tag === 'Character' ? selection.characterId : null;
	const castInRight = model.wide && character !== undefined;
	return {
		comic,
		selection,
		phone,
		medium,
		sidePanels,
		toggleName,
		panelsGone,
		character,
		currentId,
		castInRight,
		panel,
		shown,
		ai,
		drawn,
		drawnPicture,
		selectedPage,
		detailsInRight,
	};
});

export type Frame = ReturnType<typeof frameOf>;
