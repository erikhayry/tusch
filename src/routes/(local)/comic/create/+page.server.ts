import { CREATE_COMIC_ACTION } from '#lib/features/comics/contracts/createComic.ts';
import { GENERATE_STYLE_ACTION } from '#lib/features/comics/contracts/generateStyle.ts';
import { CREATE_PANEL_IMAGE_ACTION } from '#lib/features/panels/contracts/createPanelImage.ts';
import {
	createComicAction,
	createPanelImageAction,
	generateStyleAction,
} from '#lib/server/actions/generation-actions.ts';
import type { Actions } from './$types';

export const actions = {
	[CREATE_COMIC_ACTION]: (event) => createComicAction(event),
	// A quick strip (REQ-583) makes its panel images from here, one request each, once it is created.
	[CREATE_PANEL_IMAGE_ACTION]: (event) => createPanelImageAction(event),
	// The Custom style's words become a description and an example picture (REQ-602-1).
	[GENERATE_STYLE_ACTION]: (event) => generateStyleAction(event),
} satisfies Actions;
