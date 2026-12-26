// What goes with a drawing: a reference per character, and photos.
import type { Html } from 'effect/ui/html';
import { FileDrop, Menu } from 'effect/ui/kit';
import { PANEL_PHOTO_MAX } from '#lib/features/panels/contracts/create-panel-image.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../../stored-image/stored-image';
import { referenceChoices } from '../cast';
import attachedStyles from './attachments.module.css';
import textStyles from '../text.module.css';
import panelTextStyles from '../panel-text.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { type Drawer, IMAGE_TYPES, PanelImageMessage } from './model';
import { AttachButton } from './focus';

/** The reference menu's item that turns a chip off. */
export const NO_REFERENCE = 'none';

/**
 * A reference chip per character the panel can show (docs/v2/ux-proposal.md, "Generate
 * drawer"): off until the user picks one of the character's crops from other panels in its
 * menu, and off again with "No reference" (REQ-100-1, REQ-323-4, REQ-439-1).
 */
export const referencesField = (h: Html.H<PanelImageMessage>, comic: Comic, drawer: Drawer) => {
	const choices = referenceChoices(comic, drawer.panelId);
	if (choices.length === 0) {
		return null;
	}
	return h.fieldset.class(attachedStyles.references).children(
		h.legend.class(textStyles.label).children(m.characterReferences()),
		h.div.class(panelTextStyles.chips).children(
			choices.map(({ characterId, name, crops }) => {
				const chosenId = drawer.references.find(
					(chosen) => chosen.characterId === characterId,
				)?.imageId;
				const chosen = crops.find(({ image }) => image.id === chosenId);
				const items = [
					{ value: NO_REFERENCE, label: m.noReference(), checked: chosen === undefined },
					...crops.map(({ number, image }) => ({
						value: image.id,
						label: m.panelNumber({ number }),
						checked: image.id === chosenId,
					})),
				];
				const thumb = (head: (typeof crops)[number]['image']['head']) =>
					h.span.class(attachedStyles.chipThumb).children(
						StoredImage(h, {
							key: head.src,
							props: { src: head.src, alt: '', width: head.width, height: head.height },
						}),
					);
				return Menu(h, {
					key: characterId,
					props: { open: drawer.referenceMenu === characterId, items },
					onEmit: {
						RequestedOpen: () => PanelImageMessage.OpenedReferences({ characterId }),
						RequestedClose: () => PanelImageMessage.ClosedReferences(),
						Picked: ({ value }) =>
							PanelImageMessage.PickedReference({ characterId, imageId: value }),
						Highlighted: () => undefined,
						RequestedQuery: () => undefined,
						Settled: () => undefined,
					},
					view: (parts) =>
						h.div.children(
							parts
								.trigger({
									element: h.button
										.class(attachedStyles.refChip)
										.attrs({ type: 'button', 'data-on': chosen ? 'true' : 'false' }),
								})
								.children(
									h.span.class(attachedStyles.chipName).children(name),
									chosen ? thumb(chosen.image.head) : null,
									h.span.children(
										chosen ? m.panelNumber({ number: chosen.number }) : m.noReference(),
									),
								),
							parts.positioner(h.div.class(attachedStyles.menuPositioner)).children(
								parts.popup(h.div.class(surface.popup)).children(
									parts.radioGroup(h.div).children(
										items.map(({ value, label }) => {
											const crop = crops.find(({ image }) => image.id === value);
											return parts
												.radioItem({ element: h.div.class(kit.item), value })
												.children(crop ? thumb(crop.image.head) : null, label);
										}),
									),
								),
							),
						),
				});
			}),
		),
	);
};

/** The line under the photos: what is happening, or the limit once there are as many as fit. */
const photoNote = (drawer: Drawer) => {
	if (drawer.photoState === 'preparing') {
		return m.preparingPhoto();
	}
	return drawer.photos.length >= PANEL_PHOTO_MAX ? m.photoLimit() : m.photoNote();
};

/**
 * "Attach a photo" in the Generate drawer: up to PANEL_PHOTO_MAX photos go with this request
 * only and are never stored (REQ-354, REQ-551). A refused file says why next to the button
 * (REQ-354-7).
 */
export const photoField = (h: Html.H<PanelImageMessage>, drawer: Drawer) => {
	const describedBy =
		drawer.photoState === 'refused' ? 'panel-image-photo-error' : 'panel-image-photo-note';
	return FileDrop(h, {
		props: { accept: IMAGE_TYPES, multiple: true, disabled: drawer.photoState === 'preparing' },
		onEmit: {
			Picked: ({ files }) =>
				files.length === 0 ? undefined : PanelImageMessage.PickedPhoto({ files }),
			Rejected: () => PanelImageMessage.RejectedPhoto(),
		},
		view: (drop) =>
			drop.root(h.div.class(attachedStyles.photo)).children(
				drawer.photos.length === 0
					? null
					: h.div.class(attachedStyles.photoPreview).children(
							...drawer.photos.map((src, index) =>
								h.div.class(attachedStyles.photoItem).children(
									h.img.class(attachedStyles.photoImage).attrs({
										src,
										alt: m.attachedPhoto({ n: index + 1 }),
									}),
									h.button
										.class(kit.button)
										.attr('type', 'button')
										.on('click', PanelImageMessage.RemovedPhoto({ index }))
										.children(m.removePhoto({ n: index + 1 })),
								),
							),
						),
				drawer.photos.length < PANEL_PHOTO_MAX
					? drop
							.trigger(h.button.class(kit.button))
							.ref(AttachButton)
							.attr('aria-describedby', describedBy)
							.children(m.attachPhoto())
					: null,
				h.p
					.class(textStyles.hint)
					.attrs({ id: 'panel-image-photo-note', role: 'status' })
					.children(photoNote(drawer)),
				drawer.photoState === 'refused'
					? h.p
							.class(textStyles.error)
							.attrs({ id: 'panel-image-photo-error', role: 'alert' })
							.children(m.chooseImageFile())
					: null,
			),
	});
};
