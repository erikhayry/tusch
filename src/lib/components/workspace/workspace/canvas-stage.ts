// The canvas in the middle of the editor.
import { formatElapsed } from '../../activity-card/activity-card';
import { m } from '#lib/paraglide/messages.js';
import { selectionKey, type Selection } from '../selection';
import { canvasView } from '../canvas';
import styles from '../workspace.module.css';
import textStyles from '../text.module.css';
import { WorkspaceDef, type WorkspaceModel } from './model';
import type { Frame } from './frame';
import { WorkspaceMessage } from './messages';

/** The selected empty slot, while the selection it was picked under is still the one. */
export const selectedSlot = (
	model: { readonly slot: (typeof WorkspaceModel.Type)['slot'] },
	selection: Selection,
) =>
	model.slot !== null && model.slot.under === selectionKey(selection) ? model.slot.place : null;

/** The canvas at every width: from 48em it moves and zooms; on a phone its pages stack (#810). */
export const canvasStage = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { comic, panel, selection } = at;
		const stage = h.div.class(styles.stage, styles.canvasStage).children(
			canvasView(h, {
				comic,
				selection,
				revealPage: h.props.revealPage ?? null,
				zoom: model.zoom,
				fit: model.fit,
				onFitted: (zoom) => WorkspaceMessage.FittedCanvas({ zoom }),
				near: model.near,
				onNear: (page) => WorkspaceMessage.CameNear({ page }),
				moves: {
					drag: model.drag,
					landing: model.landing,
					snapped: model.snapped,
					moveHere: model.moveHere,
					onPress: (panelId, x, y) => WorkspaceMessage.PressedCanvasPanel({ panelId, x, y }),
					onMove: (x, y) => WorkspaceMessage.MovedCanvasPointer({ x, y }),
					onEnter: (place) => WorkspaceMessage.EnteredCanvasPlace({ place }),
					onLeave: (place) => WorkspaceMessage.LeftCanvasPlace({ place }),
					selectedSlot: selectedSlot(model, selection),
					onSelectSlot: (place) => WorkspaceMessage.PressedSlot({ place }),
					onOpenMoveHere: (place) => WorkspaceMessage.OpenedMoveHere({ place }),
					onCloseMoveHere: () => WorkspaceMessage.ClosedMoveHere(),
					onMoveHere: (place, panelId) => WorkspaceMessage.PickedMoveHere({ place, panelId }),
				},
				edits: {
					drawing: h.props.drawing,
					drawingTime: formatElapsed(model.drawingElapsed),
					inked: model.inking.inked,
					// Only the selected panel's boxes are editable.
					boxEdit: model.boxEdit?.panelId === panel?.id ? model.boxEdit : null,
					onDraw: at.ai ? (panelId) => WorkspaceMessage.PressedSketchDraw({ panelId }) : null,
					onStartBox: (panelId, kind, index) =>
						WorkspaceMessage.StartedBoxEdit({ panelId, kind, index }),
					onChangeBox: (text) => WorkspaceMessage.ChangedBoxEdit({ text }),
					onCancelBox: () => WorkspaceMessage.CancelledBoxEdit(),
					onSubmitBox: () => WorkspaceMessage.SubmittedBoxEdit(),
				},
			}),
			model.boxFailed
				? h.p.class(textStyles.error).attr('role', 'alert').children(m.textNotSaved())
				: null,
			model.moveFailed
				? h.p.class(textStyles.error).attr('role', 'alert').children(m.pagesNotSaved())
				: null,
		);
		return stage;
	},
);
