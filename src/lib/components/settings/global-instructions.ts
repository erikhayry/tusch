import { Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Field } from 'effect/ui/kit';
import {
	GetGlobalInstructions,
	SaveGlobalInstructions,
} from '#lib/features/settings/client/preferences.ts';
import {
	GLOBAL_INSTRUCTIONS_MAX_LENGTH,
	GlobalInstructionsSchema,
} from '#lib/features/settings/contracts/global-instructions.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

export const GlobalInstructionsMessage = UiSchema.TaggedEnum({
	ChangedInstructions: { text: Schema.String },
	SubmittedInstructions: {},
	SavedInstructions: {},
	FailedInstructions: {},
});

/** What the form says after a submit: saved, too long, or the browser kept nothing. */
const NoticeSchema = Schema.Literals(['saved', 'tooLong', 'unsaved']);

const GlobalInstructionsModel = Schema.Struct({
	/** The text typed here and not saved yet; the saved text shows until then. */
	text: Schema.NullOr(Schema.String),
	saving: Schema.Boolean,
	notice: Schema.NullOr(NoticeSchema),
});
type GlobalInstructionsModel = typeof GlobalInstructionsModel.Type;

/** The text the field shows: what was typed, else what is saved. */
const shownText = (model: GlobalInstructionsModel, saved: string | null) =>
	model.text ?? saved ?? '';

const savedOf = (result: AsyncResult.AsyncResult<string, unknown>) =>
	AsyncResult.isSuccess(result) ? result.value : null;

/**
 * "Instructions for every comic" in Settings: text added to every generation, kept only in
 * this browser (REQ-050, REQ-052, REQ-300-2). Settings draws the group around it.
 */
export const GlobalInstructionsNoDeps = Html.component({
	name: 'GlobalInstructions',
	model: GlobalInstructionsModel,
	message: GlobalInstructionsMessage,
	queries: { saved: { query: GetGlobalInstructions, args: () => ({}) } },
	// Only so a language switch redraws it: a child redraws on its own changes, and its text
	// comes from Paraglide, which the switch changes (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ text: null, saving: false, notice: null }),
	update: {
		ChangedInstructions: ($, { text }) => $.evolve({ text: () => text, notice: () => null }),
		SubmittedInstructions: ($) => {
			if ($.model.saving) {
				return $.model;
			}
			const decoded = Schema.decodeUnknownOption(GlobalInstructionsSchema)(
				shownText($.model, savedOf($.queries.saved)),
			);
			return Option.match(decoded, {
				onNone: () => $.evolve({ notice: () => 'tooLong' as const }),
				onSome: (text) =>
					$.evolve({ saving: true, notice: () => null }).run(
						SaveGlobalInstructions.make({ text }).pipe(
							Command.match({
								onSuccess: () => GlobalInstructionsMessage.SavedInstructions(),
								onFailure: () => GlobalInstructionsMessage.FailedInstructions(),
							}),
						),
					),
			});
		},
		// The query reloads the saved text, which the field shows from now on.
		SavedInstructions: ($) =>
			$.evolve({ saving: false, text: () => null, notice: () => 'saved' as const }),
		FailedInstructions: ($) => $.evolve({ saving: false, notice: () => 'unsaved' as const }),
	},
	view: (h, model) => {
		const text = shownText(model, savedOf(h.queries.saved));
		const over = text.length > GLOBAL_INSTRUCTIONS_MAX_LENGTH;
		const error = model.notice === 'tooLong' ? m.globalInstructionsTooLong() : null;
		return h.form
			.class(styles.form)
			.attr('novalidate', '')
			.on('submit', GlobalInstructionsMessage.SubmittedInstructions())
			.children(
				Field(h, {
					props: { invalid: error !== null, described: true },
					view: (field) =>
						field.root(h.div.class(styles.field)).children(
							field.label(h.label.class(styles.label)).children(m.globalInstructionsLabel()),
							// No maxlength: an over-long text must reach the contract and say why.
							field.control(
								h.textarea
									.class(kit.textarea)
									.attrs({ rows: '5', placeholder: m.globalInstructionsPlaceholder() })
									.value(text)
									.disabled(model.saving)
									.on('input', ({ value }) =>
										GlobalInstructionsMessage.ChangedInstructions({ text: value }),
									),
							),
							// The counter is part of the description, and no live region: it follows
							// typing, and the status below is what is announced (REQ-300-2).
							field.description(h.p.class(styles.hint)).children(
								h.span.class(styles.hintLine).children(m.globalInstructionsHint()),
								h.span.class(over ? styles.counterOver : styles.hintLine).children(
									m.globalInstructionsCount({
										count: text.length,
										max: GLOBAL_INSTRUCTIONS_MAX_LENGTH,
									}),
								),
							),
							field.error(h.p.class(styles.error))?.children(error),
						),
				}),
				h.button
					.class(kit.primary)
					.attr('type', 'submit')
					.disabled(model.saving)
					.children(m.saveGlobalInstructions()),
				// Not about the text: the browser refused to keep it.
				model.notice === 'unsaved'
					? h.p.class(styles.error).attr('role', 'alert').children(m.instructionsUnsaved())
					: null,
				// Always rendered, so a screen reader hears the change (forms.md, "Controls").
				h.p
					.attr('role', 'status')
					.children(model.notice === 'saved' ? m.globalInstructionsSaved() : ''),
			);
	},
});

export const GlobalInstructions = GlobalInstructionsNoDeps.pipe(
	Component.provide(Layer.mergeAll(GetGlobalInstructions.layer, SaveGlobalInstructions.layer)),
);
