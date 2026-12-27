// A new key where a failure says the key wasn't accepted (#1056), saved as Settings saves it.
import { Option, Redacted, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Field } from 'effect/ui/kit';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import {
	SaveKey,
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

/**
 * Told to the failure once the key is accepted: `Saved` when the action can be tried again, and
 * `NeededModels` when no models are chosen and the owner asks for them where the user is.
 */
export const NewKeyEvents = UiSchema.TaggedEnum({ Saved: {}, NeededModels: {} });

const NewKeyModelSchema = Schema.Struct({
	key: Secret,
	error: Schema.NullOr(KeyFieldErrorSchema),
	/** A save that failed for another reason than the key, such as a rate limit. */
	failure: Schema.NullOr(SettingsFailureReasonSchema),
	checking: Schema.Boolean,
	/** Saved, but no models are chosen, so the action can't be tried yet. */
	needsModels: Schema.Boolean,
});
type NewKeyModel = typeof NewKeyModelSchema.Type;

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
	props: Schema.Struct({
		provider: AiProviderSchema,
		label: Schema.String,
		/**
		 * The owner has its own models dialog, as New comic does (#1001): the link to Settings
		 * would leave it, and lose what was typed there.
		 */
		asksModels: Schema.Boolean,
	}),
	model: NewKeyModelSchema,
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
			const saved = $.evolve({ checking: false, key: () => EMPTY_KEY });
			if (modelsSaved) {
				return saved.emit(NewKeyEvents.Saved());
			}
			return $.props.asksModels
				? saved.emit(NewKeyEvents.NeededModels())
				: saved
						.evolve({ needsModels: true })
						.run(HtmlCommand.focus(SettingsLink, () => NewKeyMessage.Focused()));
		},
		FailedKey: ($, { reason }) => {
			const failed: Pick<NewKeyModel, 'error' | 'failure'> =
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
		const trouble = troubleWords(model.failure, provider);
		return h.div.class(styles.form).children(
			model.needsModels
				? null
				: Field(h, {
						props: { invalid: rejected !== null, described: trouble !== null },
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
								trouble === null
									? null
									: field
											.description(h.p.class(styles.error).attr('role', 'alert'))
											.children(trouble),
								field.error(h.p.class(styles.error))?.children(rejected),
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

/**
 * A save that failed for another reason than the key. Only a key that was refused or missing is
 * wrong, so this is described under the field, which isn't marked invalid.
 */
const troubleWords = (failure: NewKeyModel['failure'], provider: AiProvider) => {
	if (failure === null || failure === 'invalidKey') {
		return null;
	}
	const { message, next } = KEY_FAILURES[failure];
	return `${message(named(provider))} ${next(named(provider))}`;
};

const statusWords = (model: NewKeyModel) => {
	if (model.checking) {
		return m.checkingKeyProgress();
	}
	return model.needsModels ? m.keySavedChooseModels() : '';
};

/** The field's props for this provider's key, in the language shown now. */
export const newKeyProps = (provider: AiProvider, asksModels = false) => ({
	provider,
	asksModels,
	label: m.newKeyLabel(named(provider)),
});

export const NewKey = NewKeyNoDeps.pipe(Component.provide(SaveKey.layer));
