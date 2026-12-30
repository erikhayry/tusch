// The stage's ways to change an image without the AI: upload one, or remove it.
import type { Html } from 'effect/ui/html';
import { Separator } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import styles from '../box.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import { PanelImageMessage, type PanelImageModel } from './model';
import type { slotOf } from './slot';
import { VARIANT_ORDER, running } from './drawing';
import { RemoveButton, VersionRemoveButton } from './focus';

/**
 * Below a separator in the box (#803): make a version the image lacks, remove the version the
 * stage shows or the whole image, and Restore previous. A removal asks first. Without `ai` no
 * version is offered that only the AI could make.
 */
export const imageChanges = (
	h: Html.H<PanelImageMessage>,
	model: typeof PanelImageModel.Type,
	slot: NonNullable<ReturnType<typeof slotOf>>,
	comic: Comic,
	ai = true,
) => {
	const { image, words: slotWords } = slot;
	if (!image && !slot.hasPrevious) {
		return null;
	}
	const busy = running(model.request) || model.restoring !== null;
	const tabbed = (comic.imageFormat ?? 'both') === 'both';
	const both = image?.portrait !== undefined && image.landscape !== undefined;
	const button = (message: PanelImageMessage, label: string, byAi = false) =>
		h.button
			.class(kit.button)
			.attrs({ type: 'button', ...(byAi ? usesAi() : {}) })
			.disabled(busy)
			.on('click', message)
			.children(byAi ? aiLabel(h, label) : label);
	// A removal's button is the ref its cancelled dialog gives focus back to (#1079).
	const removeButton = (ref: typeof RemoveButton, message: PanelImageMessage, label: string) =>
		h.button
			.class(kit.button)
			.ref(ref)
			.attr('type', 'button')
			.disabled(busy)
			.on('click', message)
			.children(label);
	return [
		// With AI switched off there is no box: these are under the picture itself (#1028).
		ai ? Separator(h, { element: h.div.class(styles.boxSeparator) }) : null,
		h.div
			.class(styles.drawerActions)
			.children(
				ai && tabbed && image
					? VARIANT_ORDER.filter((variant) => !image[variant]).map((variant) =>
							button(
								PanelImageMessage.CreatedVariant({ variant }),
								slotWords.create[variant](),
								true,
							),
						)
					: null,
				tabbed && both
					? removeButton(
							VersionRemoveButton,
							PanelImageMessage.AskedRemove({ variant: model.tab }),
							m.removeThisVersion(),
						)
					: null,
				image
					? removeButton(
							RemoveButton,
							PanelImageMessage.AskedRemove({ variant: null }),
							slotWords.remove(),
						)
					: null,
				slot.hasPrevious
					? button(PanelImageMessage.PressedRestore({ panelId: slot.id }), m.restorePrevious())
					: null,
			),
	];
};
