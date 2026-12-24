// The Redraw box: the brief a drawing starts from, in the top layer beside its panel (#802).
import type { Html } from 'effect/ui/html';
import { FileDrop, Popover, Switch } from 'effect/ui/kit';
import { X } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { briefLabel, canvasAnchorId } from '../selection';
import { icon } from '../../icon/icon';
import cardStyles from '../../activity-card/activity-card.module.css';
import { RevealStage } from '../reveal-stage';
import overlayStyles from '../overlay.module.css';
import boxStyles from '../box.module.css';
import textStyles from '../text.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { BRIEF, IMAGE_TYPES, PanelImageMessage, type PanelImageModel, type Step } from './model';
import type { slotOf } from './slot';
import { BOX_ID, Instructions, SendButton } from './focus';
import { questionsStep, readingStep, reviewStep } from './redraw-steps';
import { photoField, referencesField } from './redraw-attachments';
import { imageChanges } from './image-changes';
import { running } from './drawing';

/** What a first image is drawn from, which describes the field under it (#983). */
const DRAWN_FROM_ID = 'panel-image-drawn-from';

/** The box's name: what it draws, or "Before I draw" over the AI's questions (#880). */
const boxTitle = (step: Step, cover: boolean, drawn: boolean, number: number | string) => {
	if ((step._tag === 'Questions' || step._tag === 'Reading') && step.framing) {
		return m.landscapeForPanel({ number });
	}
	if (step._tag === 'Questions') {
		return m.beforeIDrawPanel({ number });
	}
	if (step._tag === 'Review') {
		const count = step.checks.filter(({ ok }) => !ok).length;
		if (count === 0) {
			// A portrait waits for approval whether or not the AI had anything to say (#882).
			return step.checks.length === 0 ? m.portraitDrawn() : m.reviewLooksRight();
		}
		return count === 1 ? m.reviewOneOff() : m.reviewSeveralOff({ count });
	}
	if (cover) {
		return drawn ? m.redrawCover() : m.drawCover();
	}
	return drawn ? m.redrawPanel({ number }) : m.drawPanel({ number });
};

/**
 * The Redraw box (#802, design spec "Redraw box"): what should change (or, with no
 * image yet, what it is drawn from and anything to add, #983), Redraw current, photos,
 * Upload and the character references, and one button that draws. From 48em it opens beside
 * the panel's page on the canvas, clear of the panel; below, it is a sheet along the bottom.
 * Focus goes back to the button that opened it, unless a request now owns it.
 */
export const redrawBox = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	slot: NonNullable<ReturnType<typeof slotOf>>,
	comic: Comic,
	asks: boolean,
) => {
	const drawer = model.drawer?.panelId === slot.id ? model.drawer : null;
	const { panel: place, words: slotWords, image } = slot;
	const number = place?.number ?? '';
	const step = drawer?.step ?? BRIEF;
	const title = boxTitle(step, place === null, image !== undefined, number);
	// With no image there is nothing to change (#983): the box says what the AI draws from, and
	// the field is what the user may add to it.
	const source = place ? place.panel.visualDescription.trim() : m.coverDrawnFrom();
	const drawnFrom = image !== undefined || source === '' ? null : source;
	const describedBy = [
		...(drawnFrom === null ? [] : [DRAWN_FROM_ID]),
		...(place ? ['panel-image-look-note'] : []),
	].join(' ');
	return Popover(h, {
		props: {
			open: drawer !== null,
			id: BOX_ID,
			triggerId: drawer?.opener ?? null,
			initialFocus: drawer?.takeFocus ?? true,
			// Focus goes back to the opener, also as a drawing starts: it stays with the user (#804).
			finalFocus: true,
			side: 'inline-end',
			align: 'start',
			sideOffset: 16,
			// The page may start above the canvas's view: the box stays on screen all the same.
			sticky: true,
			positionMethod: 'fixed',
			...(model.wide ? { anchor: canvasAnchorId(comic, slot.id) } : {}),
		},
		onEmit: {
			RequestedOpen: () => undefined,
			// Focus leaving doesn't close it: a photo's file chooser takes focus from the page, and
			// the drawer it replaces stayed open too. Escape, Close or a press outside does.
			// Nor does a press in the dialog that asks before a removal, which is outside it.
			RequestedClose: ({ reason }) => {
				if (reason === 'focus-out' || (reason === 'outside-press' && model.removing !== null)) {
					return undefined;
				}
				return reason === 'outside-press'
					? PanelImageMessage.PressedOutside()
					: PanelImageMessage.ClosedDrawer();
			},
			Settled: () => undefined,
		},
		// A closed popover has no portal, so the view always has its wrapper.
		view: (parts) =>
			h.div.children(
				parts.portal(h.div)?.children(
					parts.backdrop(h.div.class(surface.backdrop, overlayStyles.boxBackdrop)) ?? null,
					parts.positioner(h.div.class(boxStyles.boxPositioner)).children(
						parts
							.popup(h.div.class(boxStyles.drawer))
							.onMount(RevealStage())
							.children(
								drawer === null
									? null
									: h.form
											.class(boxStyles.boxForm)
											.attr('novalidate', '')
											.on('submit', PanelImageMessage.Submitted())
											.children(
												h.div
													.class(boxStyles.boxHead)
													.children(
														parts.title(h.h2.class(boxStyles.boxTitle)).children(title),
														parts
															.close(h.button.class(kit.iconButton))
															.attrs({ type: 'button', 'aria-label': m.close() })
															.children(icon(h, X)),
													),
												...(step._tag === 'Reading'
													? readingStep(h, number, step.framing)
													: step._tag === 'Questions'
														? questionsStep(h, step, image !== undefined)
														: step._tag === 'Review'
															? reviewStep(
																	h,
																	step,
																	number,
																	parts.initialFocus,
																	slot.image?.landscape !== undefined,
																)
															: [
																	drawnFrom === null
																		? null
																		: h.p
																				.class(boxStyles.drawnFrom)
																				.attr('id', DRAWN_FROM_ID)
																				.children(
																					place
																						? [h.strong.children(`${m.scene()}:`), ' ', drawnFrom]
																						: drawnFrom,
																				),
																	h.label
																		.class(textStyles.label)
																		.attr('for', 'panel-image-instructions')
																		.children(briefLabel(image)),
																	parts.initialFocus(
																		h.textarea
																			.class(kit.textarea)
																			.ref(Instructions)
																			.attrs({
																				id: 'panel-image-instructions',
																				rows: image === undefined ? '2' : '3',
																				...(describedBy !== '' && {
																					'aria-describedby': describedBy,
																				}),
																			})
																			.value(drawer.instructions)
																			.on('input', ({ value }) =>
																				PanelImageMessage.ChangedInstructions({ text: value }),
																			),
																	),
																	// A cover changes no one's look and takes no references or photo: it
																	// draws from the comic as a whole (docs/v2/ux-proposal.md, "Cover").
																	place
																		? h.p
																				.class(textStyles.hint)
																				.attr('id', 'panel-image-look-note')
																				.children(
																					comic.written ? m.writtenLookNote() : m.lookNote(),
																				)
																		: null,
																	// Hidden when there is no image to start from (#781).
																	image
																		? Switch(h, {
																				props: { checked: drawer.useCurrentImage },
																				onToggle: () => PanelImageMessage.ToggledCurrentImage(),
																				view: (switchParts) =>
																					h.div.children(
																						h.label.class(cardStyles.notify).children(
																							switchParts
																								.root(h.button.class(kit.switch))
																								.attr(
																									'aria-describedby',
																									'panel-image-current-hint',
																								)
																								.children(
																									switchParts.thumb(h.span.class(kit.thumb)),
																								),
																							slotWords.useCurrent(),
																						),
																						h.p
																							.class(textStyles.hint)
																							.attr('id', 'panel-image-current-hint')
																							.children(m.redrawCurrentHint()),
																					),
																			})
																		: null,
																	place ? referencesField(h, comic, drawer) : null,
																	place ? photoField(h, drawer) : null,
																	h.div.class(boxStyles.drawerActions).children(
																		boxUpload(h, model),
																		h.button
																			.class(kit.primary)
																			.ref(SendButton)
																			.attrs({ type: 'submit', ...usesAi() })
																			.children(
																				aiLabel(h, asks ? m.next() : image ? m.redraw() : m.draw()),
																			),
																	),
																	imageChanges(h, model, slot, comic),
																]),
											),
							),
					),
				),
			),
	});
};

/** Upload in the box: the user's own picture instead of a drawn one (REQ-584). */
const boxUpload = (h: Html.H<PanelImageMessage>, model: typeof PanelImageModel.Type) =>
	FileDrop(h, {
		props: {
			accept: IMAGE_TYPES,
			disabled: running(model.request) || model.uploading !== null,
		},
		onEmit: {
			Picked: ({ files: [file] }) =>
				file === undefined ? undefined : PanelImageMessage.PickedUpload({ file }),
			Rejected: () => PanelImageMessage.RejectedUpload(),
		},
		view: (drop) =>
			drop
				.root(h.span)
				.children(drop.trigger(h.button.class(kit.button)).children(m.uploadImage())),
	});
