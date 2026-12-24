// The crop on screen: fixing it, moving its box, and saying it is not this character.
import { Command, Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import {
	FixCharacterCrop,
	RemoveCharacterMark,
	SaveCropBox,
	UndoCropFix,
} from '#lib/features/panels/client/character-crops.ts';
import type { Comic } from '#lib/types/comic.ts';
import { shownVariant } from '../selection';
import { type Box, CastMessage, type CastModel, CastTabDef } from './model';

/** How far one arrow key press moves or resizes the crop box, in the image's pixels. */
export const BOX_STEP = 10;

export const cropId = (imageId: string) => `crop-${imageId}`;
export const NameRef = Html.ref('Cast.name', 'h3');
export const FixButton = Html.ref('Cast.fix', 'button');
export const FullCrop = Html.ref('Cast.full', 'div');
const focusOn = <N extends HTMLElement>(
	ref: Parameters<typeof HtmlCommand.focus<N, Component.Noop>>[0],
) => HtmlCommand.focus(ref, () => Component.noop);

/** The crop the inspector shows: its character, its panel's number, and the image it came from. */
export const inspected = (comic: Comic, imageId: string | null) => {
	if (imageId === null) {
		return null;
	}
	for (const character of comic.characters) {
		const crop = character.images.find(({ id }) => id === imageId);
		if (crop) {
			const index = comic.panels.findIndex(({ id }) => id === crop.panelId);
			const panel = comic.panels[index];
			const source = panel && shownVariant(panel.image);
			const placed = source?.characters?.find(({ id }) => id === character.id);
			const boxes = crop.boxes ?? placed;
			return { character, crop, number: index + 1, source, boxes };
		}
	}
	return null;
};

export const fixing = (model: CastModel) => model.fix !== null && model.fix.failure === null;

/** A crop request's or change's arguments, from the crop the inspector shows. */
const argsOf = (comic: Comic, imageId: string) => {
	const shown = inspected(comic, imageId);
	return shown ? { comicId: comic.id, characterId: shown.character.id, imageId } : null;
};

/** The box moved by `step`, kept whole and inside the picture. */
const moved = (
	box: Box,
	{ dx, dy, dw, dh }: { dx: number; dy: number; dw: number; dh: number },
	width: number,
	height: number,
): Box => {
	const w = Math.min(width, Math.max(BOX_STEP, Math.round(box.width + dw)));
	const h = Math.min(height, Math.max(BOX_STEP, Math.round(box.height + dh)));
	return {
		x: Math.min(width - w, Math.max(0, Math.round(box.x + dx))),
		y: Math.min(height - h, Math.max(0, Math.round(box.y + dy))),
		width: w,
		height: h,
	};
};

/** Fix crop: asking the AI for a better crop, and undoing it. */
export const fixUpdates = {
	// One fix at a time: a repeat while one runs starts nothing (REQ-032).
	PressedFix: CastTabDef.update('PressedFix', ($) => {
		const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
		if (!args || fixing($.model)) {
			return $.model;
		}
		return $.evolve({
			fix: () => ({ imageId: args.imageId, failure: null }),
			box: () => null,
			runs: (n) => n + 1,
			changeFailed: () => false,
		}).run(
			FixCharacterCrop.make(args).pipe(
				Command.match({
					onSuccess: () => CastMessage.Fixed(),
					onFailure: ({ reason, details }) => CastMessage.FixFailed({ reason, details }),
				}),
				// The fixed crop is in the comic before the card goes, so focus can move to it.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// After an AI request, focus goes to the result: the new full-body crop.
	Fixed: CastTabDef.update('Fixed', ($) => $.evolve({ fix: () => null }).run(focusOn(FullCrop))),
	FixFailed: CastTabDef.update('FixFailed', ($, { reason, details }) =>
		$.evolve({ fix: (fix) => fix && { ...fix, failure: { reason, details } } }),
	),
	CancelledFix: CastTabDef.update('CancelledFix', ($) =>
		$.evolve({ fix: () => null }).run(Command.interrupt(FixCharacterCrop), focusOn(FixButton)),
	),
	ClosedFixFailure: CastTabDef.update('ClosedFixFailure', ($) =>
		$.evolve({ fix: () => null }).run(focusOn(FixButton)),
	),
	PressedUndo: CastTabDef.update('PressedUndo', ($) => {
		const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
		if (!args || $.model.changing || fixing($.model)) {
			return $.model;
		}
		return $.evolve({ changing: () => true, changeFailed: () => false, box: () => null }).run(
			UndoCropFix.make(args).pipe(
				Command.match({
					onSuccess: () => CastMessage.Undone(),
					onFailure: () => CastMessage.ChangeFailed(),
				}),
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// Undo removes its own button: focus goes to Fix crop, which stays (REQ-219-2), or to the
	// crop while AI is switched off, which hides Fix crop (#1028).
	Undone: CastTabDef.update('Undone', ($) =>
		$.evolve({ changing: () => false }).run(
			$.reads.preferences.ai ? focusOn(FixButton) : focusOn(FullCrop),
		),
	),
};

/** A crop on screen: opening it, moving its box, and saying it is not this character. */
export const cropUpdates = {
	OpenedCrop: CastTabDef.update('OpenedCrop', ($, { imageId }) =>
		$.evolve({ inspecting: () => imageId, box: () => null, changeFailed: () => false }),
	),
	// A fix keeps running when the inspector closes; its card shows when it opens again.
	ClosedCrop: CastTabDef.update('ClosedCrop', ($) =>
		$.evolve({ inspecting: () => null, box: () => null, confirming: () => false }),
	),
	PressedNotThis: CastTabDef.update('PressedNotThis', ($) => $.evolve({ confirming: () => true })),
	CancelledNotThis: CastTabDef.update('CancelledNotThis', ($) =>
		$.evolve({ confirming: () => false }),
	),
	ConfirmedNotThis: CastTabDef.update('ConfirmedNotThis', ($) => {
		const args = $.model.inspecting && argsOf($.props.comic, $.model.inspecting);
		if (!args || $.model.changing) {
			return $.evolve({ confirming: () => false });
		}
		return $.evolve({
			confirming: () => false,
			changing: () => true,
			changeFailed: () => false,
		}).run(
			RemoveCharacterMark.make(args).pipe(
				Command.match({
					onSuccess: () => CastMessage.Removed({ characterId: args.characterId }),
					onFailure: () => CastMessage.ChangeFailed(),
				}),
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// The thumbnail the inspector opened from is gone: focus goes to the character's name.
	Removed: CastTabDef.update('Removed', ($, { characterId }) =>
		$.evolve({ changing: () => false, inspecting: () => null, box: () => null }).run(
			focusOn(NameRef.at(characterId)),
		),
	),
	MovedBox: CastTabDef.update('MovedBox', ($, step) => {
		const shown = inspected($.props.comic, $.model.inspecting);
		const source = shown?.source;
		const start = $.model.box ?? shown?.boxes?.head;
		if (!source || !start || fixing($.model)) {
			return $.model;
		}
		return $.evolve({ box: () => moved(start, step, source.width, source.height) });
	}),
	PressedSaveBox: CastTabDef.update('PressedSaveBox', ($) => {
		const shown = inspected($.props.comic, $.model.inspecting);
		const { box } = $.model;
		if (!shown?.boxes || box === null || $.model.changing || fixing($.model)) {
			return $.model;
		}
		return $.evolve({ changing: () => true, changeFailed: () => false }).run(
			SaveCropBox.make({
				comicId: $.props.comic.id,
				characterId: shown.character.id,
				imageId: shown.crop.id,
				boxes: { head: box, full: shown.boxes.full },
			}).pipe(
				Command.match({
					onSuccess: () => CastMessage.SavedBox(),
					onFailure: () => CastMessage.ChangeFailed(),
				}),
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	SavedBox: CastTabDef.update('SavedBox', ($) =>
		$.evolve({ changing: () => false, box: () => null }).run(focusOn(FullCrop)),
	),
	ChangeFailed: CastTabDef.update('ChangeFailed', ($) =>
		$.evolve({ changing: () => false, changeFailed: () => true }),
	),
};
