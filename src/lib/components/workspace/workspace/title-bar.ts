// The bar with the way back, the title, Read and Export.
import { Tooltip } from 'effect/ui/kit';
import { LibraryBig, PanelLeftClose, PanelLeftOpen } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { HeaderHeight } from '../../header/header-height';
import { icon } from '../../icon/icon';
import { shareMenu } from '../../share-menu/share-menu';
import titleBarStyles from './title-bar.module.css';
import textStyles from '../text.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import type { Frame } from './frame';
import { WorkspaceMessage } from './messages';
import { PanelsToggle } from './refs';

/** The More menu's own item beside the ways out, on a phone (#810). */
export const MORE_SETTINGS = 'settings';

/** The workspace's Export menu: the file to read and the backup. */
const SHARE_ACTIONS = ['file', 'backup'] as const;

/** The bar (#794): the way back, the title, the side panels' toggle, and Read and Export. */
export const titleBar = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type, at: Frame) => {
	const { comic, phone, sidePanels, toggleName, panelsGone } = at;
	// The title, cut to one line beside the panel's buttons from 48em; a screen reader hears
	// all of it (#900). Under it, where the comic is kept.
	const titleArea = h.div
		.class(titleBarStyles.titleRow)
		.children(
			h.h1.class(titleBarStyles.title).children(h.props.title),
			h.p.class(titleBarStyles.saved).children(m.savedInBrowser()),
		);
	// The Library button: an icon, named in a tooltip (docs/canvas-editor/design.md, "Editor").
	const libraryLink = Tooltip(h, {
		props: { open: model.libraryTip, delay: 300 },
		onEmit: {
			RequestedOpen: () => WorkspaceMessage.ShowedLibraryTip({ open: true }),
			RequestedClose: () => WorkspaceMessage.ShowedLibraryTip({ open: false }),
		},
		view: (tip) =>
			h.span
				.class(textStyles.tipHost)
				.children(
					tip
						.trigger(
							h.a
								.class(kit.iconButton)
								.attrs({ href: AppRoute.Library.href(), 'aria-label': m.library() }),
						)
						.children(icon(h, LibraryBig)),
					tip.positioner(h.div).children(tip.popup(h.div.class(surface.tip)).children(m.library())),
				),
	});

	const panelsToggle = Tooltip(h, {
		key: 'panels-tip',
		props: { open: model.barTip === 'panels', delay: 300 },
		onEmit: {
			RequestedOpen: () => WorkspaceMessage.ShowedBarTip({ tip: 'panels' }),
			RequestedClose: () => WorkspaceMessage.ShowedBarTip({ tip: null }),
		},
		view: (tip) =>
			h.span
				.class(textStyles.tipHost)
				.children(
					tip
						.trigger(
							h.button
								.class(kit.iconButton, titleBarStyles.panelsToggle)
								.ref(PanelsToggle)
								.attrs({ type: 'button', 'aria-label': toggleName })
								.on('click', WorkspaceMessage.ToggledSidePanels()),
						)
						.children(icon(h, sidePanels === 'hidden' ? PanelLeftOpen : PanelLeftClose)),
					tip.positioner(h.div).children(tip.popup(h.div.class(surface.tip)).children(toggleName)),
				),
	});

	// Read and Export, at the top of the right panel. Printing belongs to the Reader, which
	// prints the comic, not the editor (REQ-89).
	const actions = h.div.class(titleBarStyles.barEnd).children(
		h.a
			.class(kit.button)
			.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
			.children(m.read()),
		// On a phone, More holds the ways out and Settings, which the left panel has from 48em.
		shareMenu(h, {
			key: 'share',
			open: model.shareOpen,
			actions: SHARE_ACTIONS,
			trigger: phone ? m.more() : m.export(),
			triggerClass: kit.button,
			extras: phone ? [{ value: MORE_SETTINGS, label: m.settings() }] : [],
			onOpen: () => WorkspaceMessage.OpenedShare(),
			onClose: () => WorkspaceMessage.ClosedShare(),
			onPick: (value) => WorkspaceMessage.PickedShare({ value }),
		}),
	);

	// The bar (#794): the way back, the title and the comic's kind, and Read and Export. On a
	// phone it sticks to the top, with More for Export (#810); from the breakpoint its two ends
	// head the left and the right panel.
	const bar = h.div
		.class(titleBarStyles.bar)
		.onMount(HeaderHeight())
		.children(
			h.div
				.class(titleBarStyles.barStart)
				.children(libraryLink, titleArea, phone || panelsGone ? null : panelsToggle),
			actions,
		);
	return bar;
});
