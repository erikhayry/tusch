import { Command } from 'effect/ui';
import { RemovePanelImage } from '#lib/features/panels/client/remove-panel-image.ts';
import { RestorePanelImage } from '#lib/features/panels/client/restore-panel-image.ts';
import { UploadPanelImage } from '#lib/features/panels/client/upload-panel-image.ts';
import { PanelImageDef, PanelImageMessage } from './model';
import { hasImage, other, running, tabMoved } from './drawing';
import { offerRestore, withdrawOffer } from './restore-offer';
import {
	focusGenerate,
	focusImage,
	focusRemove,
	focusSend,
	focusTalk,
	focusVersionRemove,
} from './focus';

/** Changes to the image with no AI: an upload, a removal and going back to the last one. */
export const changeUpdates = {
	// One upload at a time, and none while an image is being made for this panel.
	PickedUpload: PanelImageDef.update('PickedUpload', ($, { file }) => {
		const panelId = $.props.panelId;
		if (panelId === null || $.model.uploading !== null || $.model.request?.panelId === panelId) {
			return $.model;
		}
		return $.evolve({
			uploading: () => ({ panelId, replaces: hasImage($.props.comic, panelId) }),
			uploadError: () => null,
		}).run(
			UploadPanelImage.make({ comicId: $.props.comic.id, panelId, file }).pipe(
				Command.match({
					onSuccess: (variant) => PanelImageMessage.Uploaded({ variant }),
					onFailure: ({ reason }) => PanelImageMessage.FailedUpload({ reason }),
				}),
				// The new image is in the comic before focus moves to it.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	RejectedUpload: PanelImageDef.update('RejectedUpload', ($) => {
		const panelId = $.props.panelId;
		return panelId === null
			? $.model
			: $.evolve({ uploadError: () => ({ panelId, reason: 'unreadable' as const }) });
	}),
	// Focus goes to the new image only where it shows: the user may be on another panel.
	Uploaded: PanelImageDef.update('Uploaded', ($, { variant }) => {
		const upload = $.model.uploading;
		const replaced = upload?.replaces ? upload.panelId : null;
		const done = $.evolve({
			uploading: () => null,
			tab: variant,
			partial: () => null,
			...(replaced === null ? {} : { offered: () => replaced }),
		})
			.run(...(replaced === null ? [] : [offerRestore($.props.comic, replaced)]))
			.emit(...tabMoved($.model.tab, variant));
		return upload?.panelId === $.props.panelId ? done.run(focusImage) : done;
	}),
	FailedUpload: PanelImageDef.update('FailedUpload', ($, { reason }) => {
		const panelId = $.model.uploading?.panelId ?? null;
		return $.evolve({
			uploading: () => null,
			uploadError: () => (panelId === null ? null : { panelId, reason }),
		});
	}),
	AskedRemove: PanelImageDef.update('AskedRemove', ($, { variant }) => {
		const panelId = $.props.panelId;
		if (panelId === null || running($.model.request)) {
			return $.model;
		}
		return $.evolve({
			removing: () => ({ panelId, variant, confirmed: false }),
			changeFailed: () => null,
		});
	}),
	// Focus goes back to the button that asked: "Remove this version" or the whole image's (#1079).
	CancelledRemove: PanelImageDef.update('CancelledRemove', ($) => {
		const variant = $.model.removing?.variant ?? null;
		return $.evolve({ removing: () => null }).run(
			variant === null ? focusRemove : focusVersionRemove,
		);
	}),
	// A second confirm while the first is removing does nothing.
	ConfirmedRemove: PanelImageDef.update('ConfirmedRemove', ($) => {
		const removing = $.model.removing;
		if (removing === null || removing.confirmed) {
			return $.model;
		}
		return $.evolve({ removing: () => ({ ...removing, confirmed: true }) }).run(
			RemovePanelImage.make({
				comicId: $.props.comic.id,
				panelId: removing.panelId,
				variant: removing.variant,
			}).pipe(
				Command.match({
					onSuccess: () => PanelImageMessage.Removed(),
					onFailure: () => PanelImageMessage.FailedRemove(),
				}),
				// The image is gone from the comic before the dialog's answer shows.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// One variant gone: the tab moves to the one left. The whole image gone: there is nothing
	// left to restore (REQ-176-2). Removed from the Redraw box, focus stays in it, on its own
	// Redraw or Draw (#803); else it goes to the image, or to the stage's Draw.
	Removed: PanelImageDef.update('Removed', ($) => {
		const removing = $.model.removing;
		const variant = removing?.variant ?? null;
		if (variant !== null) {
			return $.evolve({ removing: () => null, tab: other(variant) })
				.run($.model.drawer ? focusSend : focusImage)
				.emit(...tabMoved($.model.tab, other(variant)));
		}
		const withdrawn = $.model.offered !== null && $.model.offered === removing?.panelId;
		return $.evolve({
			removing: () => null,
			partial: () => null,
			...(withdrawn ? { offered: () => null } : {}),
		}).run(...(withdrawn ? [withdrawOffer] : []), $.model.drawer ? focusSend : focusGenerate);
	}),
	FailedRemove: PanelImageDef.update('FailedRemove', ($) => {
		const removing = $.model.removing;
		return $.evolve({
			removing: () => null,
			changeFailed: () =>
				removing && {
					panelId: removing.panelId,
					change: removing.variant === null ? ('image' as const) : ('version' as const),
				},
		}).run(focusRemove);
	}),
	// From the stage or the toast, on whichever panel that one offers. A repeat does nothing.
	PressedRestore: PanelImageDef.update('PressedRestore', ($, { panelId }) => {
		if ($.model.restoring !== null) {
			return $.model;
		}
		const withdrawn = $.model.offered === panelId;
		return $.evolve({
			restoring: () => panelId,
			changeFailed: () => null,
			partial: () => null,
			...(withdrawn ? { offered: () => null } : {}),
		}).run(
			...(withdrawn ? [withdrawOffer] : []),
			RestorePanelImage.make({ comicId: $.props.comic.id, panelId }).pipe(
				Command.match({
					onSuccess: () => PanelImageMessage.Restored(),
					onFailure: () => PanelImageMessage.FailedRestore(),
				}),
				// The image is back before focus moves.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// "Restore previous" is gone with its step, so focus goes to Generate (REQ-803-4).
	Restored: PanelImageDef.update('Restored', ($) => {
		const shown = $.model.restoring === $.props.panelId;
		const done = $.evolve({ restoring: () => null });
		// A kids panel's last picture is back, with Talk to the AI under it (#757).
		const adult = $.model.drawer ? focusSend : focusGenerate;
		const target = $.props.comic.kids ? focusTalk : adult;
		return shown ? done.run(target) : done;
	}),
	FailedRestore: PanelImageDef.update('FailedRestore', ($) => {
		const panelId = $.model.restoring;
		return $.evolve({
			restoring: () => null,
			changeFailed: () => (panelId === null ? null : { panelId, change: 'restore' as const }),
		});
	}),
	DismissedOffer: PanelImageDef.update('DismissedOffer', ($) => $.evolve({ offered: () => null })),
};
