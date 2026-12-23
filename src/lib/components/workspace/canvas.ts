// The whole comic on one canvas (#796, docs/canvas-editor/design.md, "Canvas"): the cover, then
// every page with its panels drawn in their layout, with their captions and speech in the
// comic's looks. A panel is a link to its address, so choosing one selects it as the storyboard
// does, and the address follows the selection. The pages sit in rows, the canvas moves and its
// layer zooms (#797).
import { Component, Mount } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { SlidersHorizontal } from 'lucide';
import { isInComic, pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	type Comic,
	isPanelsComic,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import type { PanelTextKind } from '#lib/features/panels/contracts/panel-text.ts';
import { boxLookOf } from '../box-looks/box-looks';
import { icon } from '../icon/icon';
import { isTallCell } from '../reader/reading-order';
import { StoredImage } from '../stored-image/stored-image';
import { LAYOUT_NAMES } from './page-layouts';
import { CANVAS_COVER_ID, CANVAS_OUT_ID, canvasPageId, hrefOf, type Selection } from './selection';
import { DealPages, OPENING } from '../opening';
import { DragCanvas, FitCanvas, LiftDragged, NearOnView, RevealOnCanvas } from './canvas-mounts';
import { pickMenu } from './move-menu';
import { drawingMark, inking, pencils, snap, sound } from './drawing-effect';
import { type Inking, newPicture } from './inking';
import { hasOutOfDateLandscape } from './needs-image';
import { sketchOf } from './sketch';
import styles from './canvas.module.css';
import boxStyles from './box-edit.module.css';
import kit from '../kit/controls.module.css';

/** A panel's link on the canvas, which focus follows after the panel moves (#799). */
export const canvasPanelRef = (panelId: string) => Html.ref(`Canvas.panel-${panelId}`, 'a');
/**
 * A page's settings button on the canvas, which focus goes to as it is chosen from a phone's
 * Pages (#810, #890).
 */
export const canvasPageRef = (page: number) => Html.ref(`Canvas.page-${page}`, 'a');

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

const samePlace = (a: PanelPlace, b: PanelPlace) => a.page === b.page && a.slot === b.slot;

/** A box of the selected panel, a button that edits its text in place (#800, REQ-019). */
export const canvasBoxRef = (panelId: string, kind: PanelTextKind, index: number) =>
	Html.ref(`Canvas.box-${panelId}-${kind}-${index}`, 'button');
/** The field a box turns into while its text is edited. */
export const CanvasBoxField = Html.ref('Canvas.box-field', 'input');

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
	/** "Draw" on a panel with no image (#830). */
	readonly onDraw: (panelId: string) => M;
	readonly onStartBox: (panelId: string, kind: PanelTextKind, index: number) => M;
	readonly onChangeBox: (text: string) => M;
	readonly onCancelBox: () => M;
	readonly onSubmitBox: () => M;
};

/** The picture a cell shows: the variant its shape needs, as the Reader picks it. */
const variantOf = (image: ResponsivePanelImage | undefined, tall: boolean) =>
	tall ? (image?.portrait ?? image?.landscape) : (image?.landscape ?? image?.portrait);

export const canvasView = <M>(
	h: Html.H<M>,
	{
		comic,
		selection,
		revealPage,
		zoom,
		fit,
		onFitted,
		near,
		onNear,
		moves,
		edits,
	}: {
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
	},
) => {
	const { drag } = moves;
	// A drag over a slot or "Not in comic" outlines it and says "Drop here"; the handlers send
	// only once a press has become a drag, so hovering stays out of the log (REQ-713).
	const isOver = (place: PanelPlace) =>
		drag?.over !== null && drag?.over !== undefined && samePlace(drag.over, place);
	const dropAttrs = (place: PanelPlace) => (isOver(place) ? { 'data-drop-target': '' } : {});
	const entered = (place: PanelPlace) => (drag?.moved ? moves.onEnter(place) : undefined);
	const left = (place: PanelPlace) => (drag?.moved ? moves.onLeave(place) : undefined);
	/** A dragged panel is loose: it follows the pointer, and waits unseen while its drop is written (#829). */
	const loose = (panelId: string) => ({
		'data-dragged': drag?.moved && drag.panelId === panelId ? '' : undefined,
		'data-landing': moves.landing === panelId ? '' : undefined,
	});
	/**
	 * The landing is its slot's, not the panel's own frame: the frame is drawn again as the panel
	 * is selected, and would land twice.
	 */
	const landed = (panelId: string | null) => ({
		'data-snapped': panelId !== null && moves.snapped === panelId ? '' : undefined,
	});
	const snapOf = (panelId: string | null) =>
		panelId !== null && moves.snapped === panelId ? snap(h) : null;
	const dropLabel = (place: PanelPlace) =>
		isOver(place) ? h.span.class(styles.dropHere).children(m.dropHere()) : null;
	const looks = { caption: boxLookOf(comic, 'caption'), speech: boxLookOf(comic, 'speech') };
	const numbers = new Map(comic.panels.map((panel, index) => [panel.id, { panel, index }]));
	const selectedId = selection._tag === 'Panel' ? selection.panelId : null;

	const styled = <B extends { readonly attr: (name: 'style', value: string) => B }>(
		box: B,
		style: string | null,
	) => (style === null ? box : box.attr('style', style));

	/** Captions over the top, speech over the bottom, as the Reader draws them. */
	/**
	 * The room between a panel's captions and its lines. With no image it holds the start of the
	 * scene, over the sketch (#830): decoration too, as the right panel has the whole scene.
	 */
	const between = (panel: Panel) => {
		const scene = panel.visualDescription.trim();
		return panel.image !== undefined || scene === ''
			? h.span.class(styles.spacer)
			: h.span
					.class(styles.spacer, styles.sceneRoom)
					.attr('aria-hidden', 'true')
					.children(h.span.class(styles.scene).attr('data-scene', '').children(scene));
	};

	const boxes = (panel: Panel) =>
		h.div
			.class(styles.boxes)
			.attr('aria-hidden', 'true')
			.children(
				...panel.captions.map((caption, index) =>
					styled(
						h.span.key(`caption-${index}`).class(...looks.caption.classes),
						looks.caption.style,
					).children(caption),
				),
				between(panel),
				...panel.dialogue.map(({ text }, index) =>
					styled(
						h.span.key(`line-${index}`).class(...looks.speech.classes),
						looks.speech.style,
					).children(text),
				),
			);

	/** The field a box turns into while its text is edited, with Save and Cancel. */
	const boxField = (edit: CanvasBoxEdit) => {
		const label = edit.kind === 'caption' ? m.editCaption : m.editLine;
		return h.form
			.key(`edit-${edit.kind}-${edit.index}`)
			.class(boxStyles.boxForm)
			.attr('novalidate', '')
			.on('submit', edits.onSubmitBox())
			.children(
				h.input
					.class(boxStyles.boxInput)
					.ref(CanvasBoxField)
					.attrs({
						type: 'text',
						'aria-label': label({ number: edit.index + 1 }),
						...(edit.empty
							? { 'aria-invalid': 'true', 'aria-describedby': 'canvas-box-error' }
							: {}),
					})
					.value(edit.text)
					.on('input', ({ value }) => edits.onChangeBox(value))
					.on('keydown', ({ key }) => (key === 'Escape' ? edits.onCancelBox() : undefined)),
				edit.empty
					? h.p.class(boxStyles.boxError).attr('id', 'canvas-box-error').children(m.textEmpty())
					: null,
				h.span
					.class(boxStyles.boxActions)
					.children(
						h.button.class(kit.button).attr('type', 'submit').children(m.save()),
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.on('click', edits.onCancelBox())
							.children(m.cancel()),
					),
			);
	};

	/**
	 * The selected panel's boxes, over its picture: each a button that edits its text in place,
	 * as page edit mode's were (#800). They sit beside the panel's link, as a link holds no button.
	 */
	const editableBoxes = (panel: Panel) => {
		const box = (kind: PanelTextKind, index: number, text: string) => {
			const edit = edits.boxEdit;
			if (edit?.panelId === panel.id && edit.kind === kind && edit.index === index) {
				return boxField(edit);
			}
			const look = kind === 'caption' ? looks.caption : looks.speech;
			const label = kind === 'caption' ? m.editCaptionText : m.editLineText;
			return styled(h.button.class(...look.classes, boxStyles.box), look.style)
				.key(`${kind}-${index}`)
				.ref(canvasBoxRef(panel.id, kind, index))
				.attrs({ type: 'button', 'aria-label': label({ number: index + 1, text }) })
				.on('click', edits.onStartBox(panel.id, kind, index))
				.children(text);
		};
		return h.div
			.class(styles.boxes, styles.editableBoxes)
			.children(
				...panel.captions.map((caption, index) => box('caption', index, caption)),
				between(panel),
				...panel.dialogue.map(({ text }, index) => box('line', index, text)),
			);
	};

	/**
	 * A panel with no image looks started (#830): a faint ready-made sketch, picked by how many
	 * characters the panel has. Decoration: the Draw button beside
	 * the link says that the panel has no image.
	 */
	const sketch = (panel: Panel) =>
		h.span.class(styles.sketch).attrs({ 'aria-hidden': 'true', 'data-sketch': sketchOf(panel) });

	/**
	 * A picture. Until its page is near the view it shows the picture's small copy, blurred
	 * (#902), so a long comic's pages are not empty; only the full pictures load once near (REQ-039).
	 */
	const picture = (
		image: ResponsivePanelImage | undefined,
		tall: boolean,
		shown = true,
		panel?: Panel,
	) => {
		const variant = variantOf(image, tall);
		return variant === undefined
			? panel === undefined
				? h.span.class(styles.emptyFrame).attr('aria-hidden', 'true')
				: sketch(panel)
			: StoredImage(h, {
					key: variant.src,
					props: {
						src: variant.src,
						alt: '',
						width: variant.width,
						height: variant.height,
						copy: !shown,
					},
				});
	};

	const inkedIn = (panelId: string, tall: boolean) =>
		newPicture(edits.inked, panelId, variantOf(numbers.get(panelId)?.panel.image, tall));

	/** A panel: a link that selects it, outlined while it is selected. */
	const panelCell = (panelId: string, tall: boolean, shown: boolean) => {
		const found = numbers.get(panelId);
		if (found === undefined) {
			return null;
		}
		const selected = panelId === selectedId;
		const drawing = edits.drawing === panelId;
		const inked = inkedIn(panelId, tall);
		const link = h.a
			// Keyed by whether it is selected, and the zoom, so it is brought into view each time it
			// is chosen and each time the zoom changes (#797).
			.key(`${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
			.class(styles.panel)
			.ref(canvasPanelRef(panelId))
			.attrs({
				href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
				draggable: 'false',
				...(selected ? { 'aria-current': 'true' } : {}),
			})
			// A press is a drag once it moves (#799): mouse and pen only, as touch scrolls, and the
			// browser's own drag of a link would take the pointer (REQ-713).
			.on('pointerdown', ({ button, pointerType, x, y }) =>
				button === 0 && pointerType !== 'touch' ? moves.onPress(panelId, x, y) : undefined,
			)
			.on('dragstart', () => undefined, { preventDefault: 'always' })
			// Named by its own text, so its name and what it shows don't disagree: the boxes are
			// hidden from screen readers, and the name is in the link, unseen.
			.children(
				h.span.class(styles.visuallyHidden).children(m.panelNumber({ number: found.index + 1 })),
				picture(found.panel.image, tall, shown, found.panel),
				drawing ? pencils(h, comic.style, found.panel) : null,
				inked === undefined ? null : inking(h, comic.style, found.panel, inked),
				// The selected panel's boxes are drawn over it as buttons instead.
				selected ? null : boxes(found.panel),
			);
		// The frame is what comes into view, so it is keyed as its link is (#797).
		const frame = h.div
			.key(`frame-${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
			.class(styles.panelFrame)
			.attr('data-drawing', drawing ? '' : undefined)
			.attrs(loose(panelId))
			.children(
				link,
				selected ? editableBoxes(found.panel) : null,
				// Beside the link, so its name stays the panel's number (REQ-301).
				// The time isn't in a live region: the status bar announces the drawing once.
				drawing ? drawingMark(h, edits.drawingTime) : null,
				// A panel with no image offers to draw it, where the sketch is (#830).
				!drawing && variantOf(found.panel.image, tall) === undefined
					? h.button
							.class(kit.primary, styles.drawSketch)
							// Named with its panel, and that it has no image: the sketch is decoration.
							.attrs({
								type: 'button',
								'aria-haspopup': 'dialog',
								'aria-label': m.drawPanelNoImage({ number: found.index + 1 }),
							})
							.on('click', edits.onDraw(panelId))
							.children(m.draw())
					: null,
				// Its portrait was redrawn after its landscape was made (#883).
				!drawing && hasOutOfDateLandscape(comic, found.panel)
					? h.span.class(styles.badge).children(m.landscapeOutOfDate())
					: null,
			);
		return selected ? frame.onMount(RevealOnCanvas()) : frame;
	};

	/** What a cell says for a moment: its panel landed, or its new image did. */
	const word = (panelId: string | null, tall: boolean) =>
		panelId !== null && inkedIn(panelId, tall) ? sound(h, comic.style) : snapOf(panelId);

	const cover =
		comic.layout === 'strip'
			? null
			: h.a
					.key(`cover-${selection._tag === 'Cover' ? 'selected' : 'idle'}`)
					.class(styles.panel, styles.cover)
					.attrs({
						id: CANVAS_COVER_ID,
						[OPENING.cover]: '',
						href: hrefOf(comic.id, { _tag: 'Cover' }),
						...(selection._tag === 'Cover' ? { 'aria-current': 'true' } : {}),
					})
					.children(
						h.span.class(styles.visuallyHidden).children(m.cover()),
						picture(comic.cover, true),
					);

	// The panels out of the comic, in one area under the cover, by title and with no number:
	// readers never see them (#798, Decision 2).
	const outIds = pagesOf(comic).flatMap(({ side }) => side);
	const outPanel = (panelId: string) => {
		const panel = numbers.get(panelId)?.panel;
		if (panel === undefined) {
			return null;
		}
		const selected = panelId === selectedId;
		const name =
			panel.editorialTitle.trim() ||
			panel.captions[0]?.trim() ||
			panel.dialogue[0]?.text.trim() ||
			m.notInComic();
		const link = h.a
			.key(`${panelId}-${selected ? `selected-${zoom}` : 'idle'}`)
			.class(styles.outPanel)
			.ref(canvasPanelRef(panelId))
			.attrs({
				href: hrefOf(comic.id, { _tag: 'Panel', panelId }),
				draggable: 'false',
				...(selected ? { 'aria-current': 'true' } : {}),
			})
			.on('pointerdown', ({ button, pointerType, x, y }) =>
				button === 0 && pointerType !== 'touch' ? moves.onPress(panelId, x, y) : undefined,
			)
			.on('dragstart', () => undefined, { preventDefault: 'always' })
			.children(name);
		return h.li
			.key(panelId)
			.class(styles.outItem)
			.attrs({ ...loose(panelId), ...landed(panelId) })
			.children(selected ? link.onMount(RevealOnCanvas()) : link, snapOf(panelId));
	};
	// "Not in comic" takes a drop while a panel is dragged, even with no panel out yet.
	const outPlace: PanelPlace = { page: 0, slot: null };
	const outArea =
		outIds.length === 0 && !drag?.moved
			? null
			: h.div
					.class(styles.outArea)
					.attrs({
						id: CANVAS_OUT_ID,
						role: 'group',
						'aria-label': m.notInComic(),
						...dropAttrs(outPlace),
					})
					.on('pointerenter', () => entered(outPlace))
					.on('pointerleave', () => left(outPlace))
					.children(
						h.p.class(styles.outHeading).attr('aria-hidden', 'true').children(m.notInComic()),
						h.ul.class(styles.outList).children(outIds.map(outPanel)),
						dropLabel(outPlace),
					);
	// An empty comic says so where its pages would be; the bottom bar adds its first panel (#805).
	const none =
		comic.panels.length === 0 ? h.p.class(styles.noPanels).children(m.noPanelsYet()) : null;
	const first =
		cover === null && outArea === null && none === null
			? null
			: h.div.class(styles.coverColumn).children(cover, none, outArea);

	/**
	 * An empty slot and its two ways to fill it (#799): a new panel written for it, or a panel
	 * moved into it, numbered if it is in the comic and named by its title if not.
	 */
	const emptySlot = (place: PanelPlace & { readonly slot: number }) => {
		const others = comic.panels.flatMap((panel) => {
			const found = numbers.get(panel.id);
			return found === undefined
				? []
				: [
						{
							value: panel.id,
							label: isInComic(comic, panel.id)
								? m.panelNumber({ number: found.index + 1 })
								: panel.editorialTitle.trim() || m.notInComic(),
						},
					];
		});
		const open = moves.moveHere !== null && samePlace(moves.moveHere, place);
		const selected = moves.selectedSlot !== null && samePlace(moves.selectedSlot, place);
		return h.div.class(styles.emptySlot).children(
			h.span.children(m.emptySlot()),
			h.button
				.class(kit.button)
				.attrs({
					type: 'button',
					'aria-label': m.selectEmptySlot({ slot: place.slot + 1 }),
					'aria-pressed': selected ? 'true' : 'false',
				})
				.on('click', moves.onSelectSlot(place))
				.children(m.selectSlot()),
			others.length === 0
				? null
				: pickMenu(h, {
						key: `move-here-${place.page}-${place.slot}`,
						label: m.movePanelHereSlot({ slot: place.slot + 1 }),
						text: m.movePanelHere(),
						open,
						// Only the open menu lists the panels.
						items: open ? others : [],
						classes: {
							root: styles.moveMenu,
							trigger: kit.button,
							positioner: styles.movePositioner,
							popup: kit.popup,
							item: kit.item,
						},
						onOpen: () => moves.onOpenMoveHere(place),
						onClose: () => moves.onCloseMoveHere(),
						onPick: (panelId) => moves.onMoveHere(place, panelId),
					}),
		);
	};

	/**
	 * A Panels comic shows no pages (#896): each panel in reading order, with its number, in rows.
	 * Its slot is still where a drop puts another panel, which the workspace makes a move in the
	 * order. A panel's pictures are drawn once its page comes near the view, as a page's are.
	 */
	const panelItems = pagesOf(comic).flatMap((page, at) =>
		page.slots.flatMap((panelId, slot) => {
			const found = panelId === null ? undefined : numbers.get(panelId);
			if (panelId === null || found === undefined) {
				return [];
			}
			const number = at + 1;
			const place = { page: at, slot };
			const cell = h.div
				.class(styles.cell, styles.panelCell)
				.attrs({ ...dropAttrs(place), ...landed(panelId) })
				.on('pointerenter', () => entered(place))
				.on('pointerleave', () => left(place))
				.children(
					panelCell(panelId, true, near.includes(number)),
					dropLabel(place),
					word(panelId, true),
				);
			return [
				h.div
					.key(`panel-${panelId}`)
					.class(styles.page)
					.attr('data-page', String(number))
					.children(
						h.span
							.class(styles.pageLabel)
							.attr('aria-hidden', 'true')
							.children(m.panelNumber({ number: found.index + 1 })),
						near.includes(number)
							? cell
							: cell.onMount(NearOnView({ margin: '25%' }).pipe(Mount.map(() => onNear(number)))),
					),
			];
		}),
	);

	const pages = isPanelsComic(comic)
		? panelItems
		: pagesOf(comic).map((page, at) => {
				const number = at + 1;
				const shown = near.includes(number);
				const pageSelected = selection._tag === 'Page' && selection.page === number;
				const label = m.pageLabel({ number, layout: LAYOUT_NAMES[page.layout]() });
				const frame = h.div
					.key(`page-${number}`)
					.class(styles.page)
					.attrs({
						id: canvasPageId(number),
						role: 'group',
						'aria-label': label,
						'data-page': String(number),
					})
					.children(
						// The page's own address opens the canvas there (#796, Decision 5). Its settings
						// button, beside its label, selects the page and opens its settings (#890); the
						// frame is named by the label, so the text itself is not read twice.
						h.div.class(styles.pageHead).children(
							h.span.class(styles.pageLabel).attr('aria-hidden', 'true').children(label),
							h.a
								.class(styles.pageSettings)
								.ref(canvasPageRef(number))
								.attrs({
									href: hrefOf(comic.id, { _tag: 'Page', page: number }),
									'aria-label': m.pageSettings({ number }),
									...(pageSelected ? { 'aria-current': 'true' } : {}),
								})
								.children(icon(h, SlidersHorizontal)),
						),
						(shown
							? h.ol.class(styles.grid)
							: // A page not yet near the view says when it comes near, then draws its pictures.
								h.ol
									.class(styles.grid)
									.onMount(NearOnView({ margin: '25%' }).pipe(Mount.map(() => onNear(number))))
						)
							.attr('data-layout', page.layout)
							.children(
								page.slots.map((panelId, slot) => {
									const place = { page: at, slot };
									return h.li
										.key(panelId ?? `empty-${slot}`)
										.class(styles.cell)
										.attrs({ ...dropAttrs(place), ...landed(panelId) })
										.on('pointerenter', () => entered(place))
										.on('pointerleave', () => left(place))
										.children(
											panelId === null
												? emptySlot(place)
												: panelCell(panelId, isTallCell(page.layout, slot), shown),
											dropLabel(place),
											word(panelId, isTallCell(page.layout, slot)),
										);
								}),
							),
					);
				return revealPage === number ? frame.onMount(RevealOnCanvas()) : frame;
			});

	// As square as the pages make it, so fitting it to the window keeps them readable.
	const columns = Math.ceil(Math.sqrt(pages.length + (first === null ? 0 : 1)));
	return (
		h.div
			.class(styles.canvas)
			// A group, not a region: the selection's own region stays the first one in the main.
			.attrs({ role: 'group', 'aria-label': m.canvasLabel() })
			// Only a press that hasn't become a drag yet hears its moves (REQ-713).
			.on('pointermove', ({ x, y }) =>
				drag !== null && !drag.moved ? moves.onMove(x, y) : undefined,
			)
			.onMount(DragCanvas())
			.children(
				h.div
					.class(styles.layer)
					.onMount(LiftDragged())
					.attrs({
						style: `--canvas-zoom: ${zoom / 100}; --canvas-columns: ${columns}`,
						...(isPanelsComic(comic) ? { 'data-panels': '' } : {}),
					})
					.children(
						first,
						...pages,
						// Opened from a tile in the Library, the cover and pages move into place (#832).
						// On a marker of its own: an element takes one mount, and the layer has one.
						h.span
							.key('deal')
							.class(styles.fitMarker)
							.onMount(DealPages().pipe(Mount.map(() => Component.noop))),
						fit === 0
							? null
							: h.span
									.key(`fit-${fit}`)
									.class(styles.fitMarker)
									.onMount(
										FitCanvas().pipe(
											Mount.map((percent) =>
												percent === null ? Component.noop : onFitted(percent),
											),
										),
									),
					),
			)
	);
};
