// The style: picking one, describing one to the AI, and Your styles.
import { Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { AsyncResult } from 'effect/reactivity';
import { GenerateStyle } from '#lib/features/comics/client/generate-style.ts';
import { DeleteStyle, SaveStyle } from '#lib/features/comics/client/saved-style-store.ts';
import {
	SaveStyleInputSchema,
	type SavedStyle,
} from '#lib/features/comics/contracts/saved-style.ts';
import { ComicStyleSchema, CUSTOM_STYLE_MAX_LENGTH, PresetStyleSchema } from '#lib/types/comic.ts';
import { customStyleError } from '../composer-input';
import { CUSTOM, ComposerDef, type ComposerModel, clearError } from './model';
import { ComposerMessage } from './messages';

export const CustomStyleField = Html.ref('Composer.customStyle', 'textarea');
export const GenerateButton = Html.ref('Composer.generateStyle', 'button');
export const StyleMenuButton = Html.ref('Composer.styleMenu', 'button');
export const StyleCard = Html.ref('Composer.styleCard', 'button');

/** The saved styles once read; none while they load or when they can't be read. */
export const savedStylesOf = (
	result: AsyncResult.AsyncResult<ReadonlyArray<SavedStyle>, unknown>,
) => (AsyncResult.isSuccess(result) ? result.value : []);

/** The chosen card: a saved style's id, or the style itself. */
export const chosenCard = (model: ComposerModel) =>
	model.mode === 'strip' ? model.stripStyle : (model.savedStyle ?? model.style);

const focusCard = (value: string) => HtmlCommand.focus(StyleCard.at(value), () => Component.noop);

/** The style: picking one, describing one to the AI, and Your styles. */
export const styleUpdates = {
	PickedStyle: ComposerDef.update('PickedStyle', ($, { value }) => {
		// A quick strip has the built-in styles only.
		if ($.model.mode === 'strip') {
			const preset = Schema.decodeUnknownOption(PresetStyleSchema)(value);
			return preset._tag === 'Some' ? $.evolve({ stripStyle: preset.value }) : $.model;
		}
		const errors = clearError($.model, 'customStyle');
		const style = Schema.decodeUnknownOption(ComicStyleSchema)(value);
		if (style._tag === 'Some') {
			return $.evolve({ style: style.value, savedStyle: () => null, errors });
		}
		const saved = savedStylesOf($.queries.savedStyles).find(({ id }) => id === value);
		return saved ? $.evolve({ style: CUSTOM, savedStyle: () => saved.id, errors }) : $.model;
	}),
	ChangedCustomStyle: ComposerDef.update('ChangedCustomStyle', ($, { text }) =>
		$.evolve({ customStyle: text, errors: clearError($.model, 'customStyle') }),
	),
	RequestedStyle: ComposerDef.update('RequestedStyle', ($) => {
		// One generation at a time (REQ-032, REQ-602-1).
		if ($.model.generating) {
			return $.model;
		}
		const words = $.model.customStyle.trim();
		if (words === '' || words.length > CUSTOM_STYLE_MAX_LENGTH) {
			// Nothing is sent, and the frame stays empty (REQ-602-2).
			return $.evolve({
				errors: { ...$.model.errors, customStyle: words === '' ? 'noWords' : 'tooLong' },
			}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop));
		}
		return $.evolve({
			generating: true,
			styleFailure: () => null,
			pictureFailed: false,
			errors: clearError($.model, 'customStyle'),
			styleRuns: (runs) => runs + 1,
		}).run(
			GenerateStyle.make({ words }).pipe(
				Command.match({
					onSuccess: ({ name, description, picture }) =>
						ComposerMessage.SucceededStyle({ name, description, picture: picture ?? null }),
					onFailure: ({ reason, details }) => ComposerMessage.FailedStyle({ reason, details }),
				}),
			),
		);
	}),
	// The new description replaces the words, and focus goes to it (REQ-602-1).
	SucceededStyle: ComposerDef.update('SucceededStyle', ($, { name, description, picture }) =>
		$.evolve({
			generating: false,
			customStyle: description,
			generated: () => ({ name, picture }),
			pictureFailed: picture === null,
		}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop)),
	),
	// What the user wrote stays (REQ-602-5).
	FailedStyle: ComposerDef.update('FailedStyle', ($, { reason, details }) =>
		$.evolve({ generating: false, styleFailure: () => ({ reason, details }) }),
	),
	CancelledStyle: ComposerDef.update('CancelledStyle', ($) =>
		$.evolve({ generating: false }).run(
			Command.interrupt(GenerateStyle),
			HtmlCommand.focus(GenerateButton, () => Component.noop),
		),
	),
	ClosedStyleFailure: ComposerDef.update('ClosedStyleFailure', ($) =>
		$.evolve({ styleFailure: () => null }).run(
			HtmlCommand.focus(GenerateButton, () => Component.noop),
		),
	),
	RequestedSaveStyle: ComposerDef.update('RequestedSaveStyle', ($) => {
		const { generated } = $.model;
		if ($.model.savingStyle || generated === null) {
			return $.model;
		}
		// The description as it reads now: the user may have edited it (REQ-602-4).
		const input = Schema.decodeUnknownOption(SaveStyleInputSchema)({
			name: generated.name,
			description: $.model.customStyle,
			...(generated.picture !== null && { picture: generated.picture }),
		});
		if (input._tag === 'None') {
			return $.evolve({
				errors: { ...$.model.errors, customStyle: customStyleError($.model.customStyle) },
			}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop));
		}
		return $.evolve({ savingStyle: true, styleStorageFailed: false }).run(
			SaveStyle.make({ style: input.value }).pipe(
				Command.match({
					onSuccess: (id) => ComposerMessage.SavedStyle({ id }),
					onFailure: () => ComposerMessage.FailedStyleStorage(),
				}),
				// The new card is listed before it is chosen and focused.
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// The saved card is chosen, and Custom is empty again for the next one (REQ-604-1).
	SavedStyle: ComposerDef.update('SavedStyle', ($, { id }) =>
		$.evolve({
			savingStyle: false,
			style: CUSTOM,
			savedStyle: () => id,
			customStyle: '',
			generated: () => null,
			pictureFailed: false,
		}).run(focusCard(id)),
	),
	OpenedStyleMenu: ComposerDef.update('OpenedStyleMenu', ($, { id }) =>
		$.evolve({ styleMenuFor: () => id }),
	),
	ClosedStyleMenu: ComposerDef.update('ClosedStyleMenu', ($) =>
		$.evolve({ styleMenuFor: () => null }),
	),
	PickedStyleAction: ComposerDef.update('PickedStyleAction', ($, { id, action }) =>
		action === 'delete'
			? $.evolve({ styleMenuFor: () => null, confirmingStyle: () => id })
			: $.evolve({ styleMenuFor: () => null }),
	),
	CancelledStyleDelete: ComposerDef.update('CancelledStyleDelete', ($) => {
		const id = $.model.confirmingStyle;
		return $.evolve({
			confirmingStyle: () => null,
			refocus: () => (id === null ? null : { menu: id }),
		});
	}),
	SettledStyleDialog: ComposerDef.update('SettledStyleDialog', ($) => {
		const { refocus } = $.model;
		const next = $.evolve({ refocus: () => null });
		if (refocus === null) {
			return next;
		}
		return next.run(
			refocus === 'card'
				? focusCard(chosenCard(next.model))
				: HtmlCommand.focus(StyleMenuButton.at(refocus.menu), () => Component.noop),
		);
	}),
	ConfirmedStyleDelete: ComposerDef.update('ConfirmedStyleDelete', ($) => {
		const id = $.model.confirmingStyle;
		if (id === null || $.model.deletingStyle) {
			return $.model;
		}
		return $.evolve({ deletingStyle: true, styleStorageFailed: false }).run(
			DeleteStyle.make({ id }).pipe(
				Command.match({
					onSuccess: () => ComposerMessage.DeletedStyle(),
					onFailure: () => ComposerMessage.FailedStyleStorage(),
				}),
				Command.afterRefetch('10 seconds'),
			),
		);
	}),
	// A deleted chosen style gives way to Anime, the default (REQ-604-4); focus goes to the
	// chosen card once the dialog has closed, as the deleted one is gone.
	DeletedStyle: ComposerDef.update('DeletedStyle', ($) => {
		const wasChosen = $.model.savedStyle !== null && $.model.savedStyle === $.model.confirmingStyle;
		return $.evolve({
			deletingStyle: false,
			confirmingStyle: () => null,
			refocus: () => 'card' as const,
			...(wasChosen && { style: 'anime' as const, savedStyle: () => null }),
		});
	}),
	FailedStyleStorage: ComposerDef.update('FailedStyleStorage', ($) =>
		$.evolve({
			savingStyle: false,
			deletingStyle: false,
			confirmingStyle: () => null,
			styleStorageFailed: true,
		}),
	),
};
