// The panel's image with its actions, or the place where one will be.
import type { Html } from 'effect/ui/html';
import { FileDrop, makeTabs } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, type ImageVariant, ImageVariantSchema } from '#lib/types/comic.ts';
import { ActivityCard } from '../../activity-card/activity-card';
import { confirmDialog } from '../../confirm-dialog/confirm-dialog';
import { hasOutOfDateLandscape } from '../needs-image';
import { stageImage } from '../stage-image';
import styles from '../workspace.module.css';
import imageStyles from './image.module.css';
import tabStyles from '../tabs.module.css';
import textStyles from '../text.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { IMAGE_TYPES, PanelImageMessage, type PanelImageModel } from './model';
import {
	type Loop,
	VARIANT_ORDER,
	asksFirst,
	drawsFromPortrait,
	hasShownPicture,
	running,
	singleVariant,
} from './drawing';
import { UPLOAD_ERRORS, VARIANT_WORDS, changeError, slotOf } from './slot';
import { BOX_ID, GenerateButton, ImageFrame, REDRAW_ID } from './focus';
import { imageChanges } from './image-changes';
import { redrawBox } from './redraw-box';

const VariantTabs = makeTabs({ value: ImageVariantSchema });

/**
 * The portrait was redrawn after the landscape was made (#883): said in words, with the one way
 * to make them match again, unless AI is switched off (#1028).
 */
const outOfDateNote = (h: Html.H<PanelImageMessage>, ai: boolean, disabled: boolean) =>
	h.div.class(imageStyles.outOfDate).children(
		h.p.children(h.strong.children(m.landscapeOutOfDate()), ' ', m.landscapeOutOfDateNote()),
		ai &&
			h.button
				.class(kit.button)
				.attrs({ type: 'button', ...usesAi() })
				.disabled(disabled)
				.on('click', PanelImageMessage.CreatedVariant({ variant: 'landscape' }))
				.children(aiLabel(h, m.redrawLandscapeToMatch())),
	);

type Slot = NonNullable<ReturnType<typeof slotOf>>;

/** A variant that didn't come, offered again (REQ-103-3). */
const partialCard = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	slot: Slot,
) => {
	const partial = model.partial?.panelId === slot.id ? model.partial.variant : null;
	if (partial === null) {
		return null;
	}
	return ActivityCard(h, {
		key: `panel-image-${model.runs}-partial`,
		props: {
			activity: {
				_tag: 'Partial',
				note: VARIANT_WORDS[partial].failed(),
				retryLabel: slot.words.create[partial](),
			},
		},
		onEmit: {
			Cancelled: () => undefined,
			TriedAgain: () => PanelImageMessage.CreatedVariant({ variant: partial }),
			Closed: () => undefined,
		},
	});
};

/** Asks before the image, or one version of it, is removed. */
const removeDialog = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ id, words }: Slot,
) => {
	const removing = model.removing?.panelId === id ? model.removing : null;
	const variant = removing?.variant ?? null;
	const asked = variant
		? {
				title: VARIANT_WORDS[variant].removeTitle(),
				description: m.removeVersionDescription(),
				confirm: m.removeThisVersion(),
			}
		: {
				title: words.removeTitle(),
				description: words.removeDescription(),
				confirm: words.remove(),
			};
	return confirmDialog(h, {
		open: removing !== null && !removing.confirmed,
		...asked,
		onCancel: () => PanelImageMessage.CancelledRemove(),
		onConfirm: PanelImageMessage.ConfirmedRemove(),
	});
};

/**
 * The heading over a panel's picture: what its button does, or with AI off, what it is. Drawn
 * here, not by the workspace, since it follows the variant tab (#1057).
 */
export const pictureHeading = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
	ai: boolean,
) => {
	const place = slotOf(comic, panelId)?.panel;
	if (!place) {
		return null;
	}
	const { image } = place.panel;
	const word = hasShownPicture(comic, image, model.tab) ? m.redraw() : m.draw();
	return h.h2.class(textStyles.heading).children(ai ? word : m.panelPicture());
};

/** The panel's image with its actions and drawer, or the activity card while one is made. */
export const stage = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	{ comic, panelId }: { readonly comic: Comic; readonly panelId: string | null },
	loop: Loop,
	ai: boolean,
) => {
	const slot = slotOf(comic, panelId);
	if (slot === null) {
		return h.div.attr('hidden', '');
	}
	const { panel: place, words: slotWords } = slot;
	const format = comic.imageFormat ?? 'both';
	const drawer = model.drawer?.panelId === slot.id ? model.drawer : null;
	const busy = running(model.request);
	// A drawing shows in the status bar, not here (#804): another panel's says so beside Redraw.
	const elsewhere = busy && model.request?.panelId !== slot.id;
	const image = slot.image;
	const busyId = elsewhere ? 'panel-image-busy' : null;
	const busyNote = busyId === null ? {} : { 'aria-describedby': busyId };
	// A panel's words follow the variant shown (#1057); the cover's, whether it has a picture.
	const drawn = place ? hasShownPicture(comic, image, model.tab) : image !== undefined;
	// Draw on a Landscape tab with no image draws it from the portrait (#1057). It opens the
	// box only when the AI asks about the framing first.
	const fromPortrait = drawer === null && drawsFromPortrait(comic, slot.id, model.tab);
	const opensBox = !fromPortrait || asksFirst(loop, comic, slot.id);
	// Focusable while it draws: the box gives focus back here as the drawing starts (#804).
	const generate = h.button
		.class(kit.button)
		.ref(GenerateButton)
		.attrs({
			id: REDRAW_ID,
			type: 'button',
			...(opensBox && {
				'aria-haspopup': 'dialog',
				'aria-expanded': drawer ? 'true' : 'false',
				'aria-controls': BOX_ID,
			}),
			'aria-disabled': busy ? 'true' : undefined,
			...usesAi(busyId),
		})
		.on(
			'click',
			fromPortrait ? PanelImageMessage.PressedApprove() : PanelImageMessage.ToggledDrawer(),
		)
		.children(aiLabel(h, drawn ? slotWords.generate() : slotWords.add()));

	const uploading = model.uploading !== null;
	const uploadError = model.uploadError?.panelId === slot.id ? model.uploadError.reason : null;
	// The cover carries the comic's title, as the Reader shows it (docs/v2/ux-proposal.md, "Cover").
	const title = place === null ? comic : null;

	// The user's own picture, by the button or a drop on the stage (REQ-584).
	return FileDrop(h, {
		props: { accept: IMAGE_TYPES, disabled: busy || uploading },
		onEmit: {
			Picked: ({ files: [file] }) =>
				file === undefined ? undefined : PanelImageMessage.PickedUpload({ file }),
			Rejected: () => PanelImageMessage.RejectedUpload(),
		},
		view: (drop) => {
			const upload = drop
				// Focus comes back here when there is no Draw or Redraw (#1028).
				.trigger(ai ? h.button.class(kit.button) : h.button.class(kit.button).ref(GenerateButton))
				.attrs(uploadError ? { 'aria-describedby': 'panel-image-upload-error' } : busyNote)
				.children(m.uploadImage());
			// One variant on the stage, with the actions it has (docs/v2/ux-proposal.md, "Panel stage").
			// The image's versions, removing and Restore previous are in the Redraw box (#803).
			const variantBody = (variant: ImageVariant) =>
				stageImage(
					h,
					image,
					image && !image[variant] ? VARIANT_WORDS[variant].missing() : slotWords.empty(),
					{ ref: ImageFrame, variant, title },
				);

			// Tabs only when the format asks for both and there is an image to show (REQ-103-4).
			const body =
				format === 'both' && image
					? VariantTabs(h, {
							props: { value: model.tab, tabs: VARIANT_ORDER.map((value) => ({ value })) },
							onEmit: {
								Selected: ({ value }) => PanelImageMessage.PickedVariant({ variant: value }),
							},
							view: (parts) =>
								parts.root(h.div.class(imageStyles.variants)).children(
									parts
										.list(h.div.class(tabStyles.tabs).attr('aria-label', m.imageVersions()))
										.children(
											VARIANT_ORDER.map((value) =>
												parts
													.tab({ element: h.button.class(tabStyles.tab), value })
													.children(VARIANT_WORDS[value].tab()),
											),
										),
									VARIANT_ORDER.map((value) =>
										parts
											.panel({ element: h.div.class(styles.tabPanel), value })
											?.children(variantBody(value)),
									),
								),
						})
					: variantBody(singleVariant(format, image));

			return drop.root(h.div.class(imageStyles.stageBody)).children(
				partialCard(h, model, slot),
				body,
				// Once, under the tabs: Redraw opens the box for the image as a whole.
				h.div.class(imageStyles.imageActions).children(ai ? generate : null, upload),
				ai ? null : imageChanges(h, model, slot, comic, false),
				hasOutOfDateLandscape(
					comic,
					comic.panels.find(({ id }) => id === slot.id),
				)
					? outOfDateNote(h, ai, busy || uploading)
					: null,
				elsewhere ? h.p.attr('id', 'panel-image-busy').children(m.imageBusy()) : null,
				uploading ? h.p.attr('role', 'status').children(m.uploadingImage()) : null,
				uploadError
					? h.p
							.class(textStyles.error)
							.attrs({ id: 'panel-image-upload-error', role: 'alert' })
							.children(UPLOAD_ERRORS[uploadError]())
					: null,
				changeError(h, model, slot.id),
				removeDialog(h, model, slot),
				ai && redrawBox(h, model, slot, comic, asksFirst(loop, comic, slot.id)),
			);
		},
	});
};
