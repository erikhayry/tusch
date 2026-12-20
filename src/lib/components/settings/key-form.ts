import { Option, Redacted, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Field } from 'effect/ui/kit';
import {
	SaveKey,
	type SettingsFailureReason,
	SettingsFailureReasonSchema,
} from '#lib/features/settings/client/settings-api.ts';
import { SaveKeyInputSchema } from '#lib/features/settings/contracts/save-key.ts';
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard } from '../activity-card/activity-card';
import { FocusOnMount } from '../focus/focus-on-mount';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

const Secret = Schema.Redacted(Schema.String);
const EMPTY_KEY = Redacted.make('');

/** What the key field says under itself: OpenAI's answer, or nothing typed. */
const KeyFieldErrorSchema = Schema.Literals(['required', 'invalidKey']);

export const KeyFormMessage = UiSchema.TaggedEnum({
	ChangedKey: { key: Secret },
	SubmittedKey: {},
	SavedKey: { modelsSaved: Schema.Boolean },
	FailedKey: { reason: SettingsFailureReasonSchema },
	CancelledKeyCheck: {},
	ClosedKeyFailure: {},
});

/** Told to the owner once OpenAI accepted the key, so it can ask for models (REQ-480). */
export const KeyFormEvents = UiSchema.TaggedEnum({ Saved: { modelsSaved: Schema.Boolean } });

const KeyFormModel = Schema.Struct({
	key: Secret,
	keyFieldError: Schema.NullOr(KeyFieldErrorSchema),
	/** A check that failed for a reason other than the key itself, such as a rate limit. */
	keyFailure: Schema.NullOr(SettingsFailureReasonSchema),
	checking: Schema.Boolean,
	/** How many key checks have started: the activity card's key, so each starts afresh. */
	keyChecks: Schema.Number,
	keySaved: Schema.Boolean,
});

/** A failed key check in the activity card: why, and what to do next (REQ-447-1). */
const KEY_FAILURES: Record<
	Exclude<SettingsFailureReason, 'invalidKey'>,
	{ message: () => string; next: () => string }
> = {
	rateLimited: { message: m.errorRateLimited, next: m.failedRateLimitedNext },
	permission: { message: m.failedPermission, next: m.failedPermissionNext },
	provider: { message: m.failedProvider, next: m.failedProviderNext },
	connection: { message: m.failedConnection, next: m.failedConnectionNext },
};

const SaveKeyButton = Html.ref('KeyForm.save', 'button');
/** Focus goes back to "Save key" when the card goes, never onto nothing (forms.md). */
const focusSaveKey = HtmlCommand.focus(SaveKeyButton, () => Component.noop);

const idle = { checking: false, keyFieldError: null, keyFailure: null } as const;

/**
 * The OpenAI key field, on Settings and in the first run's key step. The key goes to the
 * server, which checks it with OpenAI and keeps it where the page can't read it (REQ-028,
 * REQ-029); the check shows the AI activity card like any other request (REQ-449).
 */
export const KeyFormNoDeps = Html.component({
	name: 'KeyForm',
	/** For an owner that shows the form on request, such as the first run's key step. */
	props: Schema.Struct({ autofocus: Schema.Boolean }),
	model: KeyFormModel,
	message: KeyFormMessage,
	events: KeyFormEvents,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ key: EMPTY_KEY, ...idle, keyChecks: 0, keySaved: false }),
	update: {
		ChangedKey: ($, { key }) => $.evolve({ key: () => key, keySaved: false }),
		SubmittedKey: ($) => {
			if ($.model.checking) {
				return $.model;
			}
			const decoded = Schema.decodeUnknownOption(SaveKeyInputSchema)({
				key: Redacted.value($.model.key),
			});
			return Option.match(decoded, {
				onNone: () =>
					$.evolve({ keyFieldError: () => 'required' as const, keyFailure: () => null }),
				onSome: ({ key }) =>
					$.evolve({ ...idle, checking: true, keySaved: false, keyChecks: (n) => n + 1 }).run(
						SaveKey.make({ key: Redacted.make(key) }).pipe(
							Command.match({
								onSuccess: ({ modelsSaved }) => KeyFormMessage.SavedKey({ modelsSaved }),
								onFailure: ({ reason }) => KeyFormMessage.FailedKey({ reason }),
							}),
						),
					),
			});
		},
		// The typed key goes as soon as it is saved, so the page holds it no longer.
		SavedKey: ($, { modelsSaved }) =>
			$.evolve({ ...idle, key: () => EMPTY_KEY, keySaved: true }).emit(
				KeyFormEvents.Saved({ modelsSaved }),
			),
		// A key OpenAI rejects is an answer about the field, not a failed request (REQ-449-5).
		FailedKey: ($, { reason }) =>
			$.evolve(
				reason === 'invalidKey'
					? { ...idle, keyFieldError: () => 'invalidKey' as const }
					: { ...idle, keyFailure: () => reason },
			),
		CancelledKeyCheck: ($) =>
			$.evolve({ checking: false }).run(Command.interrupt(SaveKey), focusSaveKey),
		ClosedKeyFailure: ($) => $.evolve({ keyFailure: () => null }).run(focusSaveKey),
	},
	view: (h, model) => {
		const keyError =
			model.keyFieldError === 'required'
				? m.byokRequired()
				: model.keyFieldError === 'invalidKey'
					? m.invalidKey()
					: null;

		// Keyed per check and state, so each starts its clock at 0:00 and takes focus.
		const keyCard = () => {
			const failure =
				model.keyFailure === null || model.keyFailure === 'invalidKey'
					? null
					: KEY_FAILURES[model.keyFailure];
			if (!model.checking && failure === null) {
				return null;
			}
			return ActivityCard(h, {
				key: `key-check-${model.keyChecks}-${failure === null ? 'running' : 'failed'}`,
				props: {
					activity:
						failure === null
							? {
									_tag: 'Running',
									description: m.checkingKeyProgress(),
									announcement: m.checkingKeyProgress(),
									note: m.quickGenerationNote(),
									notify: false,
								}
							: {
									_tag: 'Failed',
									title: m.generationFailedKeyTitle(),
									message: failure.message(),
									nextStep: failure.next(),
									details: null,
								},
				},
				onEmit: {
					Cancelled: () => KeyFormMessage.CancelledKeyCheck(),
					TriedAgain: () => KeyFormMessage.SubmittedKey(),
					Closed: () => KeyFormMessage.ClosedKeyFailure(),
				},
			});
		};

		return h.div.class(styles.stack).children(
			h.form
				.class(styles.form)
				.attr('novalidate', '')
				.on('submit', KeyFormMessage.SubmittedKey())
				.children(
					Field(h, {
						props: { invalid: keyError !== null, described: true },
						view: (field) =>
							field.root(h.div.class(styles.field)).children(
								field.label(h.label.class(styles.label)).children(m.byok()),
								field.control(
									(h.props.autofocus ? h.input.onMount(FocusOnMount()) : h.input)
										.class(kit.field)
										.attrs({
											type: 'password',
											autocomplete: 'off',
											spellcheck: 'false',
											placeholder: m.keyPlaceholder(),
										})
										.value(Redacted.value(model.key))
										.disabled(model.checking)
										.on('input', ({ value }) =>
											KeyFormMessage.ChangedKey({ key: Redacted.make(value) }),
										),
								),
								field.description(h.p.class(styles.hint)).children(m.keyHint()),
								field.error(h.p.class(styles.error))?.children(keyError),
							),
					}),
					h.button
						.class(kit.primary)
						.attr('type', 'submit')
						.ref(SaveKeyButton)
						.disabled(model.checking)
						.children(m.add()),
				),
			keyCard(),
			// Always rendered, so a screen reader hears the change (forms.md, "Controls").
			h.p.attr('role', 'status').children(model.keySaved ? m.keyAdded() : ''),
		);
	},
});

export const KeyForm = KeyFormNoDeps.pipe(Component.provide(SaveKey.layer));
