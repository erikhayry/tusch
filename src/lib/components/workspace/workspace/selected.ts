// What is selected: its name, Delete, moves, text and page.
import { Tooltip } from 'effect/ui/kit';
import { Trash2 } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { confirmDialog } from '../../confirm-dialog/confirm-dialog';
import { icon } from '../../icon/icon';
import { moveMenu } from '../move-menu';
import { PageTools } from '../page-tools';
import { PanelText } from '../panel-text';
import { hrefOf, panelPlace, selectionKey } from '../selection';
import styles from '../workspace.module.css';
import textStyles from '../text.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import type { Frame } from './frame';
import { WorkspaceMessage } from './messages';
import { DeletePanelButton } from './refs';
import { draftRow } from './cover-settings';

/** Previous and Next, from the selected panel to the ones beside it. */
export const panelMoves = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame, panel: Panel) => {
		const { comic } = at;
		const place = panelPlace(comic, panel.id);
		if (!place) {
			return null;
		}
		// At the ends, the move is shown and marked disabled, so the bar keeps its shape.
		const move = (target: Panel | null, label: string) =>
			target === null
				? h.a.class(kit.button).attrs({ role: 'link', 'aria-disabled': 'true' }).children(label)
				: h.a
						.class(kit.button)
						.attr('href', hrefOf(comic.id, { _tag: 'Panel', panelId: target.id }))
						.children(label);
		return h.div
			.class(styles.moves)
			.children(move(place.previous, m.previousPanel()), move(place.next, m.nextPanel()));
	},
);

/** "Delete panel": a danger icon named in a tooltip, and it asks first (REQ-013, #801). */
const deletePanel = WorkspaceDef.fragment((h, model: typeof WorkspaceModel.Type, title: string) => {
	const control = h.span.class(textStyles.tipHost).children(
		Tooltip(h, {
			props: { open: model.deleteTip, delay: 300 },
			onEmit: {
				RequestedOpen: () => WorkspaceMessage.ShowedDeleteTip({ open: true }),
				RequestedClose: () => WorkspaceMessage.ShowedDeleteTip({ open: false }),
			},
			view: (tip) =>
				h.span
					.class(textStyles.tipHost)
					.children(
						tip
							.trigger(
								h.button
									.class(kit.iconButton, kit.danger)
									.ref(DeletePanelButton)
									.attrs({ type: 'button', 'aria-label': m.deletePanel() })
									.on('click', WorkspaceMessage.AskedDeletePanel()),
							)
							.children(icon(h, Trash2)),
						tip
							.positioner(h.div)
							.children(tip.popup(h.div.class(surface.tip)).children(m.deletePanel())),
					),
		}),
		confirmDialog(h, {
			open: model.deleting !== null,
			title,
			description: m.deletePanelDescription(),
			confirm: m.deletePanel(),
			onCancel: () => WorkspaceMessage.CancelledDeletePanel(),
			onConfirm: WorkspaceMessage.ConfirmedDeletePanel(),
		}),
	);
	return control;
});

/** What is selected, above its image's controls. */
export const selectedHead = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { character, detailsInRight, phone, selectedPage, shown } = at;
		const deleteTitle = (place: NonNullable<typeof shown>) =>
			place.number === null
				? m.deleteOutPanelTitle({ title: place.panel.editorialTitle })
				: m.deletePanelTitle({ number: place.number });
		// What is selected, above its image's controls: on a phone at the top of the stage, on a
		// wide screen at the top of the right panel, beside the canvas (#796).
		const head = [
			// The panel's place above its title; an untitled panel is named by its number (REQ-298-1).
			shown
				? h.p
						.class(textStyles.position)
						.children(
							shown.number === null
								? m.notInComic()
								: m.panelOfTotal({ number: shown.number, total: shown.total }),
						)
				: null,
			h.div.class(textStyles.headRow).children(
				h.h2
					.class(textStyles.heading)
					.attr('id', 'workspace-stage')
					.children(
						shown
							? shown.panel.editorialTitle.trim() ||
									(shown.number === null ? m.notInComic() : m.panelNumber({ number: shown.number }))
							: selectedPage !== null
								? m.pageNumber({ number: selectedPage })
								: (character?.name ?? (detailsInRight ? m.coverAndSettings() : m.cover())),
					),
				// A panel's Delete sits beside its name, first of its settings (#801).
				shown ? deletePanel(h, model, deleteTitle(shown)) : null,
			),
			shown && model.deleteFailed
				? h.p.class(textStyles.error).attr('role', 'alert').children(m.panelNotDeleted())
				: null,
			shown && phone && at.ai ? draftRow(h, model, shown.panel.image) : null,
			// The panel's image and its controls, where the Redraw box comes (row 13). A phone's
			// sheet places the image itself, as it may be closing.
			shown
				? h.h2
						.class(textStyles.heading)
						.children(!at.ai ? m.panelPicture() : shown.panel.image ? m.redraw() : m.draw())
				: null,
			phone ? null : h.slots.panelImage,
		];
		return head;
	},
);

/** Under the head: the panel's text, its page's layout, and Move to…. */
export const selectedTools = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { comic, selectedPage, selection, shown } = at;
		// The selected panel's page, or the selected page (#798).
		const pageTools =
			shown || selectedPage !== null
				? PageTools(h, {
						key: `page-tools-${selectionKey(selection)}`,
						props: { comic, panelId: shown?.panel.id ?? null, page: selectedPage },
						onEmit: {
							AskedAddPanel: ({ place }) => WorkspaceMessage.AskedAddPanelAt({ place }),
						},
					})
				: null;
		// The panel's Move to…, its keyboard path on every screen and for a panel out of the comic
		// too: the Pages list has no Move menus (#799, #892).
		const moveTo = shown
			? moveMenu(h, {
					comic,
					panelId: shown.panel.id,
					number: shown.number,
					open: model.moveOpen,
					classes: {
						root: styles.moveMenu,
						trigger: kit.button,
						positioner: styles.movePositioner,
						popup: surface.popup,
						item: kit.item,
					},
					onOpen: () => WorkspaceMessage.OpenedMove(),
					onClose: () => WorkspaceMessage.ClosedMove(),
					onPick: (value) => WorkspaceMessage.PickedMove({ panelId: shown.panel.id, value }),
				})
			: null;
		const panelTab = shown
			? [
					PanelText(h, {
						key: `panel-text-${shown.panel.id}`,
						props: { comic, panelId: shown.panel.id },
						onEmit: { Changed: ({ step }) => WorkspaceMessage.RecordedStep({ step }) },
					}),
				]
			: selectedPage !== null
				? null
				: h.p.class(textStyles.hint).children(m.pickPanelHint());
		return { panelTab, pageTools, moveTo };
	},
);
