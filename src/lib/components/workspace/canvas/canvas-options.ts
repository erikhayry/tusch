// What the canvas is drawn from.
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { boxLookOf } from '../../box-looks/box-looks';
import type { Selection } from '../selection';
import type { Inking } from '../inking';

/**
 * Where a panel dragged on the canvas would go: a page's slot, or "Not in comic" when `slot` is
 * null, which puts it in its own page's tray (#798).
 */
export type CanvasDrag = {
	readonly panelId: string;
	readonly moved: boolean;
	readonly over: PanelPlace | null;
};

/** Moving panels on the canvas (#799): dragging, and an empty slot's two ways to fill it. */
export type CanvasMoves<M> = {
	readonly drag: CanvasDrag | null;
	/** The panel whose drop is being written, and the one that has just landed (#829). */
	readonly landing: string | null;
	readonly snapped: string | null;
	/** The empty slot whose "Move a panel here" menu is open. */
	readonly moveHere: PanelPlace | null;
	readonly onPress: (panelId: string, x: number, y: number) => M;
	readonly onMove: (x: number, y: number) => M;
	readonly onEnter: (place: PanelPlace) => M;
	readonly onLeave: (place: PanelPlace) => M;
	/** The empty slot that is selected: the bottom bar's "Add panel" fills it (#805). */
	readonly selectedSlot: PanelPlace | null;
	readonly onSelectSlot: (place: PanelPlace) => M;
	readonly onOpenMoveHere: (place: PanelPlace) => M;
	readonly onCloseMoveHere: () => M;
	readonly onMoveHere: (place: PanelPlace, panelId: string) => M;
};

/** A box whose text is being edited on the canvas, with what is typed. */
export type CanvasBoxEdit = {
	readonly panelId: string;
	readonly kind: PanelTextKind;
	readonly index: number;
	readonly text: string;
	/** Saved empty, which is refused where it is typed. */
	readonly empty: boolean;
};

/** Editing the selected panel's boxes in place, and the panel whose image is drawn (#800). */
export type CanvasEdits<M> = {
	readonly drawing: string | null;
	/** How long it has been drawn, as "0:42". */
	readonly drawingTime: string;
	/** The panel whose new image is being inked (#824), and the pictures it had before. */
	readonly inked: Inking['inked'];
	readonly boxEdit: CanvasBoxEdit | null;
	/** "Draw" on a panel with no image (#830); none while AI is switched off (#1028). */
	readonly onDraw: ((panelId: string) => M) | null;
	readonly onStartBox: (panelId: string, kind: PanelTextKind, index: number) => M;
	readonly onChangeBox: (text: string) => M;
	readonly onCancelBox: () => M;
	readonly onSubmitBox: () => M;
};

/** The whole comic on the canvas, and what is going on in it. */
export type CanvasOptions<M> = {
	readonly comic: Comic;
	readonly selection: Selection;
	readonly revealPage: number | null;
	/** The zoom, in percent. */
	readonly zoom: number;
	/** How many times the percentage was pressed: each press measures the comic anew. */
	readonly fit: number;
	readonly onFitted: (zoom: number) => M;
	/** The pages that came near the view, whose pictures are drawn. */
	readonly near: ReadonlyArray<number>;
	readonly onNear: (page: number) => M;
	readonly moves: CanvasMoves<M>;
	readonly edits: CanvasEdits<M>;
};

/** What every part of the canvas is drawn from: its options, and what they say of the comic. */
export const canvasOf = <M>(options: CanvasOptions<M>) => ({
	...options,
	looks: {
		caption: boxLookOf(options.comic, 'caption'),
		speech: boxLookOf(options.comic, 'speech'),
	},
	numbers: new Map(options.comic.panels.map((panel, index) => [panel.id, { panel, index }])),
	selectedId: options.selection._tag === 'Panel' ? options.selection.panelId : null,
});
export type Canvas<M> = ReturnType<typeof canvasOf<M>>;
