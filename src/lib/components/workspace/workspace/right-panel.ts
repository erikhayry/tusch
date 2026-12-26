// The right region: a panel from 48em, a sheet on a phone.
import { Drawer } from 'effect/ui/kit';
import { X } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { icon } from '../../icon/icon';
import { castPeek } from '../cast-rows';
import styles from '../workspace.module.css';
import sheetsStyles from './sheets.module.css';
import kit from '../../kit/controls.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import type { Frame } from './frame';
import { panelMoves, selectedHead, selectedTools } from './selected';
import { WorkspaceMessage } from './messages';
import { castTab } from './left-panel';
import { coverSettings } from './cover-settings';

/** A phone's right region: the sheet of what is selected, and the image slot while it is closed. */
export const phoneSelection = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { panel, selectedPage, shown } = at;
		const { panelTab, pageTools, moveTo } = selectedTools(h, model, at);
		// A phone's selected panel or page, in a sheet above the bottom bar that leaves the comic
		// usable, so the bar's lists open over it (#810). The panel image slot is drawn in it while
		// it is open, else unseen, as it owns a drawing's status bar (#804).
		const sheetShown = model.sheet && (shown !== null || selectedPage !== null);
		const selectedSheet = Drawer(h, {
			key: 'selected',
			props: { open: sheetShown, modal: false, swipeDirection: 'down', finalFocus: false },
			onEmit: {
				RequestedOpen: () => undefined,
				// Only Close, Escape or a swipe: a press on the comic chooses what the sheet shows.
				RequestedClose: ({ reason }) =>
					reason === 'focus-out' || reason === 'outside-press'
						? undefined
						: WorkspaceMessage.ClosedSheet(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div.class(sheetsStyles.detailsHost).children(
					drawer.portal(h.div)?.children(
						drawer
							.viewport(h.div.class(sheetsStyles.sheetViewport, sheetsStyles.panelSheetViewport))
							.children(
								drawer
									.popup(
										h.div.class(sheetsStyles.sheet, sheetsStyles.panelSheet, sheetsStyles.edge),
									)
									.attr('aria-labelledby', 'workspace-stage')
									.children(
										drawer
											.close(h.button.class(kit.iconButton, sheetsStyles.sheetClose))
											.attrs({ type: 'button', 'aria-label': m.close() })
											.children(icon(h, X)),
										...selectedHead(h, model, at),
										// Only while it is open: as it closes, the image is drawn unseen, so it
										// is in one place at a time.
										sheetShown ? h.slots.panelImage : null,
										panel ? panelMoves(h, model, at, panel) : null,
										panelTab,
										pageTools,
										moveTo,
									),
							),
					),
				),
		});
		const phoneRight = h.section
			.class(styles.right)
			.attr('aria-label', m.inspector())
			.children(
				h.props.importedCopy ? h.p.attr('role', 'status').children(m.importedCopy()) : null,
				sheetShown ? null : h.div.class(sheetsStyles.slotHolder).children(h.slots.panelImage),
				selectedSheet,
			);
		return phoneRight;
	},
);

/** The right panel: whatever is selected. */
export const rightPanel = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { castInRight, comic, currentId, detailsInRight, medium, panel } = at;
		const { panelTab, pageTools, moveTo } = selectedTools(h, model, at);
		const top = () => {
			if (castInRight && currentId !== null) {
				return [castPeek(h, comic, currentId), castTab(h, model, at), h.slots.panelImage];
			}
			if (!model.wide) {
				return [];
			}
			return [...selectedHead(h, model, at), panel ? panelMoves(h, model, at, panel) : null];
		};
		const right = h.section
			.class(styles.right)
			.attr('aria-label', m.inspector())
			.attr('data-overlay', medium && model.over !== null ? 'end' : undefined)
			.children(
				h.props.importedCopy ? h.p.attr('role', 'status').children(m.importedCopy()) : null,
				h.div.class(styles.widthSlot).children(
					// The panel image slot stays drawn: it owns a drawing's status bar, which a panel
					// being drawn keeps while a character is chosen (#804).
					...top(),
					// The cover, or nothing picked, shows the comic's own settings (#796, #806).
					...(detailsInRight ? coverSettings(h, model, at) : []),
				),
				// The panel's text, then its page's layout and "Take out of the comic" (#801).
				detailsInRight || castInRight ? null : panelTab,
				pageTools,
				moveTo,
			);
		return right;
	},
);
