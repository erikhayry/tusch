import { Command } from 'effect/ui';
import { PANEL_PHOTO_MAX } from '#lib/features/panels/contracts/create-panel-image.ts';
import { PreparePhoto } from '#lib/features/panels/client/prepare-photo.ts';
import { DRAW_BUTTON_ID } from '../selection';
import { PanelImageDef, PanelImageMessage } from './model';
import { openBox, requestImage, running, stopReading } from './drawing';
import { REDRAW_ID, focusAttach, focusGenerate } from './focus';
import { NO_REFERENCE } from './redraw-attachments';

/** The Redraw box: opening it, what is asked in it, and closing it (#802). */
export const briefUpdates = {
	// The bottom bar's Draw or Redraw opens the box, which gives focus back to it (#802).
	AskedFocusControls: PanelImageDef.update('AskedFocusControls', ($) => {
		const panelId = $.props.panelId;
		if (panelId === null || running($.model.request)) {
			return $.model;
		}
		const typed = $.props.drawText ?? '';
		return $.evolve({
			drawer: (drawer) => {
				// Draw asks for the brief: the box keeps what is typed, and the check makes way.
				const box =
					drawer?.panelId === panelId && drawer.step._tag !== 'Review'
						? { ...drawer, opener: DRAW_BUTTON_ID }
						: openBox($.props.comic, panelId, DRAW_BUTTON_ID);
				return typed === '' ? box : { ...box, instructions: typed };
			},
		});
	}),
	// Close, Escape or a press outside: the Popover gives focus back to the opener.
	// The Kit gives focus back to the opener, but on a phone the image's actions are drawn
	// anew as the box closes, inside the selected panel's sheet, which would then take it
	// (#810): focus goes to Draw or Redraw again once they are drawn.
	ClosedDrawer: PanelImageDef.update('ClosedDrawer', ($) => {
		// Closing while the AI reads the brief ends that too (#880).
		const closed = $.evolve({ drawer: () => null }).run(...stopReading($.model.drawer));
		return $.model.drawer?.opener === REDRAW_ID ? closed.run(focusGenerate) : closed;
	}),
	ToggledDrawer: PanelImageDef.update('ToggledDrawer', ($) => {
		const panelId = $.props.panelId;
		if (panelId === null || running($.model.request)) {
			return $.model;
		}
		return $.evolve({
			// Over the check of the image, Redraw opens its box in the check's place (#881).
			drawer: (drawer) =>
				drawer?.panelId === panelId && drawer.step._tag !== 'Review'
					? null
					: openBox($.props.comic, panelId, REDRAW_ID),
		}).run(...stopReading($.model.drawer));
	}),
	ChangedInstructions: PanelImageDef.update('ChangedInstructions', ($, { text }) =>
		$.evolve({ drawer: (drawer) => drawer && { ...drawer, instructions: text } }),
	),
	OpenedReferences: PanelImageDef.update('OpenedReferences', ($, { characterId }) =>
		$.evolve({ drawer: (drawer) => drawer && { ...drawer, referenceMenu: characterId } }),
	),
	ClosedReferences: PanelImageDef.update('ClosedReferences', ($) =>
		$.evolve({ drawer: (drawer) => drawer && { ...drawer, referenceMenu: null } }),
	),
	// One crop per character: picking another replaces it, and "No reference" clears it.
	PickedReference: PanelImageDef.update('PickedReference', ($, { characterId, imageId }) =>
		$.evolve({
			drawer: (drawer) =>
				drawer && {
					...drawer,
					referenceMenu: null,
					references: [
						...drawer.references.filter((chosen) => chosen.characterId !== characterId),
						...(imageId === NO_REFERENCE ? [] : [{ characterId, imageId }]),
					],
				},
		}),
	),
	ToggledCurrentImage: PanelImageDef.update('ToggledCurrentImage', ($) =>
		$.evolve({
			drawer: (drawer) => drawer && { ...drawer, useCurrentImage: !drawer.useCurrentImage },
		}),
	),
	BoxClosed: PanelImageDef.update('BoxClosed', ($) => {
		const { request } = $.model;
		// Cancelled meanwhile: nothing is asked for.
		return request !== null && running(request)
			? $.run(requestImage($.props.comic.id, request))
			: $.model;
	}),
	// A press outside closes the box and leaves focus to the kit, which keeps it on what was
	// pressed: a link opened with Enter is such a press, and Redraw taking focus a moment
	// later moved it from where the user had tabbed on to (#966).
	PressedOutside: PanelImageDef.update('PressedOutside', ($) =>
		$.evolve({ drawer: () => null }).run(...stopReading($.model.drawer)),
	),
	// The photos are scaled down in the browser and kept only in the drawer (REQ-354-6, -8). A
	// bigger pick than the room left is cut short, so the drawer never holds more (REQ-551-1).
	PickedPhoto: PanelImageDef.update('PickedPhoto', ($, { files }) => {
		const { drawer } = $.model;
		if (drawer === null) {
			return $.model;
		}
		const chosen = files.slice(0, PANEL_PHOTO_MAX - drawer.photos.length);
		if (chosen.length === 0) {
			return $.model;
		}
		return $.evolve({
			drawer: (current) => current && { ...current, photoState: 'preparing' },
		}).run(
			PreparePhoto.make({ files: chosen }).pipe(
				Command.match({
					onSuccess: ({ dataUrls }) => PanelImageMessage.PreparedPhotos({ dataUrls }),
					onFailure: () => PanelImageMessage.FailedPhoto(),
				}),
			),
		);
	}),
	// A refused file keeps the photos already attached.
	RejectedPhoto: PanelImageDef.update('RejectedPhoto', ($) =>
		$.evolve({
			drawer: (drawer) => drawer && { ...drawer, photoState: 'refused' },
		}),
	),
	PreparedPhotos: PanelImageDef.update('PreparedPhotos', ($, { dataUrls }) =>
		$.evolve({
			drawer: (drawer) =>
				drawer && {
					...drawer,
					photos: [...drawer.photos, ...dataUrls].slice(0, PANEL_PHOTO_MAX),
					photoState: 'none',
				},
		}),
	),
	FailedPhoto: PanelImageDef.update('FailedPhoto', ($) =>
		$.evolve({
			drawer: (drawer) => drawer && { ...drawer, photoState: 'refused' },
		}),
	),
	// Focus goes back to "Attach a photo", which is always there after a removal (one of
	// fewer than the most) and never to the removed button.
	RemovedPhoto: PanelImageDef.update('RemovedPhoto', ($, { index }) =>
		$.evolve({
			drawer: (drawer) =>
				drawer && { ...drawer, photos: drawer.photos.filter((_, i) => i !== index) },
		}).run(focusAttach),
	),
};
