// What the stage says about the image it shows or lacks, and the errors of changing it.
import type { Html } from 'effect/ui/html';
import type { UploadFailureReason } from '#lib/features/panels/client/upload-panel-image.ts';
import { m } from '#lib/paraglide/messages.js';
import { COVER_ID, type Comic, type ImageFormat, type ImageVariant } from '#lib/types/comic.ts';
import { panelPlace } from '../selection';
import styles from '../workspace.module.css';
import type { PanelImageMessage, PanelImageModel } from './model';

/** What went wrong with an upload, and what to do (REQ-584-7). */
export const UPLOAD_ERRORS: Record<UploadFailureReason, () => string> = {
	unreadable: m.chooseImageFile,
	storage: m.uploadNotSaved,
};

/** What a removal or a restore that failed says. */
const CHANGE_ERRORS = {
	version: m.versionNotRemoved,
	image: m.imageNotRemoved,
	restore: m.imageNotRestored,
	keep: m.kidsKeepFailed,
	approve: m.approvalNotSaved,
};

/** Built per draw, so the words follow the language. */
const SLOT_WORDS = {
	panel: {
		generate: m.redraw,
		add: m.draw,
		empty: m.noPanelImage,
		remove: m.removeImage,
		removeTitle: m.removeImageTitle,
		removeDescription: m.removeImageDescription,
		failedTitle: m.generationFailedImageTitle,
		announcement: m.generatingImageAnnouncement,
		useCurrent: m.redrawCurrent,
		create: { portrait: m.createPortraitImage, landscape: m.createLandscapeImage },
	},
	cover: {
		generate: m.redraw,
		add: m.draw,
		empty: m.noCoverImage,
		remove: m.removeImage,
		removeTitle: m.deleteCoverTitle,
		removeDescription: m.deleteCoverDescription,
		failedTitle: m.generationFailedCoverTitle,
		announcement: m.generatingCoverAnnouncement,
		useCurrent: m.redrawCurrent,
		create: { portrait: m.createPortraitCover, landscape: m.createLandscapeCover },
	},
};

/**
 * What the stage draws for its target: a panel's image, or the cover, which is made and
 * changed the same way (docs/v2/ux-proposal.md, "Cover"). `null` when the target is gone.
 */
export const slotOf = (comic: Comic, target: string | null) => {
	if (target === COVER_ID) {
		return {
			id: COVER_ID,
			panel: null,
			image: comic.cover,
			hasPrevious: comic.previousCover !== undefined,
			words: SLOT_WORDS.cover,
		};
	}
	const place = target === null ? null : panelPlace(comic, target);
	return (
		place && {
			id: place.panel.id,
			panel: place,
			image: place.panel.image,
			hasPrevious: place.panel.previousImage !== undefined,
			words: SLOT_WORDS.panel,
		}
	);
};

/** Built per draw, so the words follow the language. */
export const VARIANT_WORDS: Record<
	ImageVariant,
	{
		tab: () => string;
		missing: () => string;
		removeTitle: () => string;
		failed: () => string;
	}
> = {
	portrait: {
		tab: m.variantTabPortrait,
		missing: m.noPortraitImage,
		removeTitle: m.removePortraitTitle,
		failed: m.portraitImageFailed,
	},
	landscape: {
		tab: m.variantTabLandscape,
		missing: m.noLandscapeImage,
		removeTitle: m.removeLandscapeTitle,
		failed: m.landscapeImageFailed,
	},
};

export const VARIANTS: Record<ImageFormat, () => string> = {
	both: m.variantBoth,
	portrait: m.variantPortrait,
	landscape: m.variantLandscape,
};

/** The change that failed on this panel, said until the next one. */
export const changeError = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	id: string,
) =>
	model.changeFailed?.panelId === id
		? h.p
				.class(styles.error)
				.attr('role', 'alert')
				.children(CHANGE_ERRORS[model.changeFailed.change]())
		: null;
