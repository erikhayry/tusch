import { CREATE_COMIC_ACTION } from '#lib/features/comics/contracts/createComic.ts';
import { CREATE_PANEL_IMAGE_ACTION } from '#lib/features/panels/contracts/createPanelImage.ts';
import {
	createComicAction,
	createPanelImageAction,
} from '#lib/server/actions/generation-actions.ts';
import type { Actions } from './$types';

export const actions = {
	[CREATE_COMIC_ACTION]: (event) => createComicAction(event),
	// A quick strip (REQ-583) makes its panel images from here, one request each, once it is created.
	[CREATE_PANEL_IMAGE_ACTION]: (event) => createPanelImageAction(event),
} satisfies Actions;
