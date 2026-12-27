// A new key where a failure says the key wasn't accepted (#1056), saved as Settings saves it.
import { Option, Redacted, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Field } from 'effect/ui/kit';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import {
	SaveKey,
	type SettingsFailureReason,
	SettingsFailureReasonSchema,
} from '#lib/features/settings/client/settings-api.ts';
import { type AiProvider, AiProviderSchema } from '#lib/features/settings/contracts/provider.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	EMPTY_KEY,
	KEY_FAILURES,
	KeyFieldErrorSchema,
	keyErrorWords,
	keyInputAttrs,
	Secret,
	typedKey,
} from './key-field';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

export const NewKeyMessage = UiSchema.TaggedEnum({
	ChangedKey: { key: Secret },
	SubmittedKey: {},
	SavedKey: { modelsSaved: Schema.Boolean },
	FailedKey: { reason: SettingsFailureReasonSchema },
	Focused: {},
});

/** Told to the failure once the key is accepted and the action can be tried again. */
export const NewKeyEvents = UiSchema.TaggedEnum({ Saved: {} });

const KeyField = Html.ref('NewKey.field', 'input');
const SettingsLink = Html.ref('NewKey.settings', 'a');
const focusField = HtmlCommand.focus(KeyField, () => NewKeyMessage.Focused());

/**
 * The key is for the provider saved last; another is chosen in Settings. It is no `<form>`,
 * since a failure can show inside one, so Enter is taken from the field itself.
 */
export const NewKeyNoDeps = Html.component({
	name: 'NewKey',
	// The label is the failure's, in its language, so a switch redraws the field (REQ-294-3).
	props: Schema.Struct({ provider: AiProviderSchema, label: Schema.String }),
	model: Schema.Struct({
		key: Secret,
		error: Schema.NullOr(KeyFieldErrorSchema),
		/** A save that failed for another reason than the key, such as a rate limit. */
		failure: Schema.NullOr(SettingsFailureReasonSchema),
		checking: Schema.Boolean,
		/** Saved, but no models are chosen, so the action can't be tried yet. */
		needsModels: Schema.Boolean,
	}),
	message: NewKeyMessage,
	events: NewKeyEvents,
}).make({
	init: () => ({
		key: EMPTY_KEY,
		error: null,
		failure: null,
		checking: false,
		needsModels: false,
	}),
	update: {
		ChangedKey: ($, { key }) => $.evolve({ key: () => key }),
		SubmittedKey: ($) => {
			if ($.model.checking) {
				return $.model;
			}
			const { provider } = $.props;
			return Option.match(typedKey($.model.key, provider), {
				onNone: () =>
					$.evolve({ error: () => 'required' as const, failure: () => null }).run(focusField),
				onSome: (key) =>
					$.evolve({ checking: true, error: () => null, failure: () => null }).run(
						SaveKey.make({ key, provider }).pipe(
							Command.match({
								onSuccess: ({ modelsSaved }) => NewKeyMessage.SavedKey({ modelsSaved }),
								onFailure: ({ reason }) => NewKeyMessage.FailedKey({ reason }),
							}),
						),
					),
			});
		},
		// The typed key goes as soon as it is saved, so the page holds it no longer.
		SavedKey: ($, { modelsSaved }) => {
			const saved = $.evolve({
				checking: false,
				key: () => EMPTY_KEY,
				needsModels: !modelsSaved,
			});
			return modelsSaved
				? saved.emit(NewKeyEvents.Saved())
				: saved.run(HtmlCommand.focus(SettingsLink, () => NewKeyMessage.Focused()));
		},
		FailedKey: ($, { reason }) => {
			const failed: { error: 'invalidKey' | null; failure: SettingsFailureReason | null } =
				reason === 'invalidKey'
					? { error: 'invalidKey', failure: null }
					: { error: null, failure: reason };
			return $.evolve({
				checking: false,
				error: () => failed.error,
				failure: () => failed.failure,
			}).run(focusField);
		},
		Focused: ($) => $.model,
	},
	view: (h, model) => {
		const { provider, label } = h.props;
		const rejected = keyErrorWords(model.error, provider);
		const other =
			model.failure === null || model.failure === 'invalidKey' ? null : KEY_FAILURES[model.failure];
		const error =
			other === null
				? rejected
				: `${other.message(named(provider))} ${other.next(named(provider))}`;
		return h.div.class(styles.form).children(
			model.needsModels
				? null
				: Field(h, {
						props: { invalid: error !== null },
						view: (field) =>
							field.root(h.div.class(styles.field)).children(
								field.label(h.label.class(styles.label)).children(label),
								field.control(
									h.input
										.ref(KeyField)
										.class(kit.field)
										.attrs({
											...keyInputAttrs(provider),
											...(model.checking ? { readonly: '' } : {}),
										})
										.value(Redacted.value(model.key))
										.on('input', ({ value }) =>
											NewKeyMessage.ChangedKey({ key: Redacted.make(value) }),
										)
										.on(
											'keydown',
											({ key, composing }) =>
												key === 'Enter' && !composing ? NewKeyMessage.SubmittedKey() : undefined,
											{ preventDefault: true },
										),
								),
								field.error(h.p.class(styles.error))?.children(error),
							),
					}),
			// Dimmed while checking rather than disabled, so it keeps focus.
			model.needsModels
				? null
				: h.button
						.class(kit.button)
						.attrs({ type: 'button', 'aria-disabled': model.checking ? 'true' : 'false' })
						.on('click', NewKeyMessage.SubmittedKey())
						.children(m.saveKeyAndRetry()),
			// Always rendered, so a screen reader hears the change (forms.md, "Controls").
			h.p.attr('role', 'status').children(statusWords(model)),
			model.needsModels
				? h.a.ref(SettingsLink).attr('href', '/settings').children(m.settings())
				: null,
		);
	},
});

const statusWords = (model: { readonly checking: boolean; readonly needsModels: boolean }) => {
	if (model.checking) {
		return m.checkingKeyProgress();
	}
	return model.needsModels ? m.keySavedChooseModels() : '';
};

/** The field's props for this provider's key, in the language shown now. */
export const newKeyProps = (provider: AiProvider) => ({
	provider,
	label: m.newKeyLabel(named(provider)),
});

export const NewKey = NewKeyNoDeps.pipe(Component.provide(SaveKey.layer));
