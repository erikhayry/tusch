// The Pages and Cast lists: the left panel's tabs from 48em, sheets on a phone.
import { Drawer, makeTabs } from 'effect/ui/kit';
import { Settings as SettingsIcon, X } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { icon } from '../../icon/icon';
import { CastTab } from '../cast-tab';
import { castRows } from '../cast-rows';
import { type LeftTab, LeftTabSchema } from '../selection';
import { Storyboard } from '../storyboard';
import { AddCharacterForm } from '../add-character';
import { panelsNeedingImage } from '../needs-image';
import styles from '../workspace.module.css';
import tabStyles from '../tabs.module.css';
import sheetsStyles from './sheets.module.css';
import textStyles from '../text.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import { type Frame, listName } from './frame';
import { detailsSheet } from './cover-settings';
import { WorkspaceMessage } from './messages';
import { LeftPanel } from './refs';

// The left panel's tabs on a wide screen (#794): the pages and panels, or the cast.
const LeftTabs = makeTabs({ value: LeftTabSchema });
const LEFT_TABS: ReadonlyArray<LeftTab> = ['pages', 'cast'];

/** The cast: a card per character on a phone, the chosen one from 48em (#807). */
export const castTab = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type, at: Frame) => {
	const { comic, currentId } = at;
	const tab = CastTab(h, {
		key: 'cast',
		props: { comic, currentId, layout: model.wide ? 'one' : 'cards' },
	});
	return tab;
});

/** What the Pages tab, or a phone's Pages list, holds. */
const pagesList = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type, at: Frame) => {
	const { comic, selection, detailsInRight } = at;
	// A quick strip has no cover, so its Pages list has a button for them: from 48em a sheet,
	// on a phone one outside the list, which closes as it opens. Any other comic's list starts
	// with its "Cover and settings" row, which selects the cover (#806, #892).
	const stripDetails = () =>
		model.wide
			? detailsSheet(h, model, at, true)
			: h.button
					.class(kit.button)
					.attr('type', 'button')
					.on('click', WorkspaceMessage.OpenedDetails())
					.children(m.coverAndSettings());
	const details = comic.layout === 'strip' ? stripDetails() : null;

	const storyboard = Storyboard(h, {
		key: 'storyboard',
		props: {
			comic,
			selection,
			drawing: h.props.drawing,
			focus: model.focus,
			add: model.add,
			deletePage: h.props.deletePage,
		},
		// On a phone the cover's row opens Cover and settings, even with the cover already
		// chosen (#892); from 48em they are the cover's right panel.
		onEmit: { ChoseCover: () => (model.wide ? undefined : WorkspaceMessage.OpenedDetails()) },
	});

	// A strip whose panel images couldn't all be made says which, with a link to each (REQ-583-4).
	const missing = panelsNeedingImage(comic);
	const needsImages =
		missing.length === 0
			? null
			: h.div.class(styles.needsImages).children(
					h.p.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.stripNeedsImages()),
					h.ul.class(styles.needsImagesList).children(
						missing.map(({ panel, number }) =>
							h.li.key(panel.id).children(
								h.a
									.attr(
										'href',
										AppRoute.Panel.href({
											params: { comicId: comic.id, panelId: panel.id },
										}),
									)
									.children(m.panelNumber({ number })),
							),
						),
					),
				);
	// What the Pages and the Cast tab hold: the left panel's from 48em, a phone's lists (#810).
	const pagesContent = [
		// What moves with the width sits in a wrapper that is always drawn, so the storyboard
		// keeps its place, and its focus, when the breakpoint answers (#796).
		h.div.class(styles.widthSlot).children(detailsInRight ? null : details),
		needsImages,
		storyboard,
	];
	return pagesContent;
});

/** What the Cast tab, or a phone's Cast list, holds. */
const castList = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type, at: Frame) => {
	const { comic, currentId } = at;
	// A new comic with these characters, in the composer, at the top of the Cast tab (REQ-499-1).
	const newEpisode = h.a
		.class(kit.button)
		.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
		.children(m.newEpisode());

	const castContent = [
		// From 48em "New episode with this cast" sits on the chosen character (#807).
		model.wide ? null : newEpisode,
		// A written comic's cast is the user's to add to; the AI casts the others (REQ-494-8).
		comic.written
			? AddCharacterForm(h, { key: 'add-character', props: { comicId: comic.id } })
			: null,
		model.wide ? castRows(h, comic, currentId) : castTab(h, model, at),
	];
	return castContent;
});

/** The left panel (#794): Pages or Cast, and Settings at the bottom. */
export const leftPanel = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { comic, medium } = at;
		// The left panel (#794): Pages, with Comic details first, or Cast; Settings at the bottom.
		const left = LeftTabs(h, {
			// The arrow keys choose as they move, as in the design's tabs (#900).
			props: {
				value: model.tab,
				tabs: LEFT_TABS.map((value) => ({ value })),
				activateOnFocus: true,
			},
			onEmit: { Selected: ({ value }) => WorkspaceMessage.PickedTab({ tab: value }) },
			view: (parts) =>
				parts
					.root(
						h.div
							.class(styles.left)
							.ref(LeftPanel)
							.attr('tabindex', '-1')
							// What lies over the canvas, for bringing the selection into view (#811).
							.attr('data-overlay', medium && model.over === 'both' ? 'start' : undefined),
					)
					.children(
						parts
							.list(h.div.class(tabStyles.tabs).attr('aria-label', m.workspaceTabs()))
							.children(
								LEFT_TABS.map((value) =>
									parts
										.tab({ element: h.button.class(tabStyles.tab), value })
										.children(listName(comic, value)),
								),
							),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'pages' })
							?.children(...pagesList(h, model, at)),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'cast' })
							?.children(...castList(h, model, at)),
						// Settings opens over the comic, which stays open under it (#793).
						h.a
							.class(styles.settingsLink)
							.attr('href', AppRoute.Settings.href())
							.children(icon(h, SettingsIcon), m.settings()),
					),
		});
		return left;
	},
);

/** On a phone the Pages and the Cast list open from the bottom bar, as sheets (#810). */
export const listSheet = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame, list: LeftTab) => {
		const { comic } = at;
		const content = list === 'pages' ? pagesList(h, model, at) : castList(h, model, at);
		const sheet = Drawer(h, {
			key: `list-${list}`,
			props: { open: model.list === list, swipeDirection: 'down', finalFocus: false },
			onEmit: {
				RequestedOpen: () => undefined,
				RequestedClose: () => WorkspaceMessage.ClosedList(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div
					.class(sheetsStyles.detailsHost)
					.children(
						drawer
							.portal(h.div)
							?.children(
								drawer.backdrop(h.div.class(surface.backdrop)),
								drawer
									.viewport(h.div.class(sheetsStyles.sheetViewport))
									.children(
										drawer
											.popup(h.div.class(sheetsStyles.sheet, sheetsStyles.listSheet))
											.children(
												h.div
													.class(sheetsStyles.sheetHead)
													.children(
														drawer
															.title(h.h2.class(textStyles.heading))
															.children(listName(comic, list)),
														drawer
															.close(h.button.class(kit.iconButton))
															.attrs({ type: 'button', 'aria-label': m.close() })
															.children(icon(h, X)),
													),
												drawer.content(h.div.class(sheetsStyles.sheetContent)).children(...content),
											),
									),
							),
					),
		});
		return sheet;
	},
);
