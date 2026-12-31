// The Redraw box: the brief a drawing starts from, in the top layer beside its panel (#802).
import type { Html } from 'effect/ui/html';
import { Popover } from 'effect/ui/kit';
import { X } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { canvasAnchorId } from '../selection';
import { hasShownPicture } from './drawing';
import { icon } from '../../icon/icon';
import { RevealStage } from '../reveal-stage';
import overlayStyles from '../overlay.module.css';
import boxStyles from '../box.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { BRIEF, PanelImageMessage, type PanelImageModel, type Step } from './model';
import type { slotOf } from './slot';
import { BOX_ID } from './focus';
import { questionsStep, readingStep, reviewStep } from './redraw-steps';
import { briefStep, type BriefAt } from './redraw-brief';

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
	const { panel: place, image } = slot;
	const number = place?.number ?? '';
	const step = drawer?.step ?? BRIEF;
	// Redraw only over the picture the tab shows (#1059); a Portrait tab with a landscape alone
	// is a Draw.
	const drawn = place ? hasShownPicture(comic, image, model.tab) : image !== undefined;
	const title = boxTitle(step, place === null, drawn, number);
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
												...stepBody(h, step, {
													model,
													slot,
													comic,
													drawer,
													asks,
													drawn,
													initialFocus: parts.initialFocus,
												}),
											),
							),
					),
				),
			),
	});
};

/** What the box holds under its name: the brief, or the AI's step after it. */
const stepBody = (h: Html.H<PanelImageMessage>, step: Step, at: BriefAt) => {
	const { slot } = at;
	const number = slot.panel?.number ?? '';
	if (step._tag === 'Reading') {
		return readingStep(h, number, step.framing, at.initialFocus);
	}
	if (step._tag === 'Questions') {
		return questionsStep(h, step, at.drawn);
	}
	if (step._tag === 'Review') {
		return reviewStep(h, step, number, at.initialFocus, slot.image?.landscape !== undefined);
	}
	return briefStep(h, at);
};
