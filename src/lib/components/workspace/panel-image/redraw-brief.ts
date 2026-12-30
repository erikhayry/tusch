// The Redraw box's first step, the brief: what should change, what the drawing starts from, and
// the button that draws (#802, #983).
import type { View } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { FileDrop, Switch } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { briefLabel } from '../selection';
import cardStyles from '../../activity-card/activity-card.module.css';
import boxStyles from '../box.module.css';
import textStyles from '../text.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { IMAGE_TYPES, PanelImageMessage, type Drawer, type PanelImageModel } from './model';
import type { slotOf } from './slot';
import { Instructions, SendButton } from './focus';
import { photoField, referencesField } from './redraw-attachments';
import { imageChanges } from './image-changes';
import { running } from './drawing';

type Slot = NonNullable<ReturnType<typeof slotOf>>;

/** What the box's steps are drawn from. */
export interface BriefAt {
	readonly model: typeof PanelImageModel.Type;
	readonly slot: Slot;
	readonly comic: Comic;
	readonly drawer: Drawer;
	/** Whether the AI asks before it draws, so the button says Next. */
	readonly asks: boolean;
	/** Whether the picture the tab shows is there, so the box says Redraw rather than Draw (#1059). */
	readonly drawn: boolean;
	readonly initialFocus: View.Part<string, [], never>;
}

/** What a first image is drawn from, which describes the field under it (#983). */
const DRAWN_FROM_ID = 'panel-image-drawn-from';

/**
 * With no image there is nothing to change (#983): the box says what the AI draws from, and
 * the field is what the user may add to it.
 */
const drawnFromOf = ({ panel: place, image }: Slot) => {
	const source = place ? place.panel.visualDescription.trim() : m.coverDrawnFrom();
	return image !== undefined || source === '' ? null : source;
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

/** Redraw current: start from the picture that is there. */
const useCurrent = (h: Html.H<PanelImageMessage>, drawer: Drawer, label: string) =>
	Switch(h, {
		props: { checked: drawer.useCurrentImage },
		onToggle: () => PanelImageMessage.ToggledCurrentImage(),
		view: (switchParts) =>
			h.div.children(
				h.label.class(cardStyles.notify).children(
					switchParts
						.root(h.button.class(kit.switch))
						.attr('aria-describedby', 'panel-image-current-hint')
						.children(switchParts.thumb(h.span.class(kit.thumb))),
					label,
				),
				h.p
					.class(textStyles.hint)
					.attr('id', 'panel-image-current-hint')
					.children(m.redrawCurrentHint()),
			),
	});

/** The brief: what should change, Redraw current, photos, Upload, the references and Draw. */
export const briefStep = (h: Html.H<PanelImageMessage>, at: BriefAt) => {
	const { model, slot, comic, drawer, asks, drawn } = at;
	const { panel: place, words: slotWords, image } = slot;
	const drawnFrom = drawnFromOf(slot);
	const describedBy = [
		...(drawnFrom === null ? [] : [DRAWN_FROM_ID]),
		...(place ? ['panel-image-look-note'] : []),
	].join(' ');
	const fromLine = place ? [h.strong.children(`${m.scene()}:`), ' ', drawnFrom] : drawnFrom;
	const lookNote = comic.written ? m.writtenLookNote() : m.lookNote();
	const again = drawn ? m.redraw() : m.draw();
	return [
		drawnFrom === null
			? null
			: h.p.class(boxStyles.drawnFrom).attr('id', DRAWN_FROM_ID).children(fromLine),
		h.label
			.class(textStyles.label)
			.attr('for', 'panel-image-instructions')
			.children(briefLabel(image)),
		at.initialFocus(
			h.textarea
				.class(kit.textarea)
				.ref(Instructions)
				.attrs({
					id: 'panel-image-instructions',
					rows: image === undefined ? '2' : '3',
					...(describedBy !== '' && { 'aria-describedby': describedBy }),
				})
				.value(drawer.instructions)
				.on('input', ({ value }) => PanelImageMessage.ChangedInstructions({ text: value })),
		),
		// A cover changes no one's look and takes no references or photo: it
		// draws from the comic as a whole (docs/v2/ux-proposal.md, "Cover").
		place
			? h.p.class(textStyles.hint).attr('id', 'panel-image-look-note').children(lookNote)
			: null,
		// Hidden when there is no image to start from (#781).
		image ? useCurrent(h, drawer, slotWords.useCurrent()) : null,
		place ? referencesField(h, comic, drawer) : null,
		place ? photoField(h, drawer) : null,
		h.div.class(boxStyles.drawerActions).children(
			boxUpload(h, model),
			h.button
				.class(kit.primary)
				.ref(SendButton)
				.attrs({ type: 'submit', ...usesAi() })
				.children(aiLabel(h, asks ? m.next() : again)),
		),
		imageChanges(h, model, slot, comic),
	];
};
