// The parts of the workspace that get focus by name.
import { Html } from 'effect/ui/html';

export const DeletePanelButton = Html.ref('Workspace.deletePanel', 'button');
// The phone's bottom bar's Pages and Cast, which get focus back as their list closes (#810).
export const ListButton = {
	pages: Html.ref('Workspace.pagesList', 'button'),
	cast: Html.ref('Workspace.castList', 'button'),
} as const;

/** The left panel, which takes focus as the side panels open over the canvas (#811). */
export const LeftPanel = Html.ref('Workspace.leftPanel', 'div');
/** The bottom bar's side panels toggle, which focus goes back to as they close. */
export const PanelsToggle = Html.ref('Workspace.panelsToggle', 'button');
