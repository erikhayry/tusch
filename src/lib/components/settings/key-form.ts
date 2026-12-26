import { Layer, Option, Redacted, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Field } from 'effect/ui/kit';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import {
	GetSettingsStatus,
	SaveKey,
	type SettingsFailureReason,
	SettingsFailureReasonSchema,
} from '#lib/features/settings/client/settings-api.ts';
import {
	type AiProvider,
	AiProviderSchema,
	OPENAI_PROVIDER,
} from '#lib/features/settings/contracts/provider.ts';
import { SaveKeyInputSchema } from '#lib/features/settings/contracts/save-key.ts';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard } from '../activity-card/activity-card';
import { FocusOnMount } from '../focus/focus-on-mount';
import { PreferencesMessage, PreferencesNoDeps } from '../preferences/preferences';
import { Choices } from './choice-group';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

const Secret = Schema.Redacted(Schema.String);
const EMPTY_KEY = Redacted.make('');

/** What the key field says under itself: the provider's answer, or nothing typed. */
const KeyFieldErrorSchema = Schema.Literals(['required', 'invalidKey']);

export const KeyFormMessage = UiSchema.TaggedEnum({
	PickedProvider: { value: Schema.String },
	ChangedKey: { key: Secret },
	SubmittedKey: {},
	SavedKey: { provider: AiProviderSchema, modelsSaved: Schema.Boolean },
	FailedKey: { reason: SettingsFailureReasonSchema },
	CancelledKeyCheck: {},
	ClosedKeyFailure: {},
});

/** Told to the owner once the provider accepted the key, so it can ask for models (REQ-480). */
export const KeyFormEvents = UiSchema.TaggedEnum({ Saved: { modelsSaved: Schema.Boolean } });

const KeyFormModel = Schema.Struct({
	/** The provider picked here; the saved key's until then. */
	provider: Schema.NullOr(AiProviderSchema),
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
	Record<'message' | 'next', (inputs: { provider: string }) => string>
> = {
	rateLimited: { message: m.errorRateLimited, next: m.failedRateLimitedNext },
	permission: { message: m.failedPermission, next: m.failedPermissionNext },
	provider: { message: m.failedProvider, next: m.failedProviderNext },
	connection: { message: m.failedConnection, next: m.failedConnectionNext },
};

/** What the form says of each provider: where its keys are made and how they start. */
const PROVIDERS: Record<AiProvider, { address: string; placeholder: () => string }> = {
	openai: { address: 'platform.openai.com/api-keys', placeholder: m.keyPlaceholder },
	google: { address: 'aistudio.google.com/apikey', placeholder: m.keyPlaceholderGoogle },
};

const SaveKeyButton = Html.ref('KeyForm.save', 'button');
/** Focus goes back to "Save key" when the card goes, never onto nothing (forms.md). */
const focusSaveKey = HtmlCommand.focus(SaveKeyButton, () => Component.noop);

const idle = { checking: false, keyFieldError: null, keyFailure: null } as const;

/** Settings opens on the saved key's provider, which only the server knows for sure. */
const providerOf = (
	model: typeof KeyFormModel.Type,
	status: AsyncResult.AsyncResult<SettingsStatus, unknown>,
) => model.provider ?? (AsyncResult.isSuccess(status) ? status.value.provider : OPENAI_PROVIDER);

/**
 * The AI provider and its key, on Settings and in the first run's key step. The key goes to the
 * server, which checks it with that provider and keeps it where the page can't read it (REQ-028,
 * REQ-029); the check shows the AI activity card like any other request (REQ-449).
 */
export const KeyFormNoDeps = Html.component({
	name: 'KeyForm',
	/** The first run shows it on request, with the cursor in it; New comic's is in a dialog. */
	props: Schema.Struct({ place: Schema.Literals(['settings', 'first-run', 'composer']) }),
	model: KeyFormModel,
	message: KeyFormMessage,
	events: KeyFormEvents,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
	queries: { status: { query: GetSettingsStatus, args: () => ({}) } },
}).make({
	init: () => ({ provider: null, key: EMPTY_KEY, ...idle, keyChecks: 0, keySaved: false }),
	update: {
		// What was said of the other provider's key is not true of this one's.
		PickedProvider: ($, { value }) =>
			Option.match(Schema.decodeUnknownOption(AiProviderSchema)(value), {
				onNone: () => $.model,
				onSome: (provider) =>
					$.model.checking
						? $.model
						: $.evolve({ ...idle, provider: () => provider, keySaved: false }),
			}),
		ChangedKey: ($, { key }) => $.evolve({ key: () => key, keySaved: false }),
		SubmittedKey: ($) => {
			if ($.model.checking) {
				return $.model;
			}
			const provider = providerOf($.model, $.queries.status);
			const decoded = Schema.decodeUnknownOption(SaveKeyInputSchema)({
				key: Redacted.value($.model.key),
				provider,
			});
			return Option.match(decoded, {
				onNone: () =>
					$.evolve({ keyFieldError: () => 'required' as const, keyFailure: () => null }),
				onSome: ({ key }) =>
					$.evolve({
						...idle,
						provider: () => provider,
						checking: true,
						keySaved: false,
						keyChecks: (n) => n + 1,
					}).run(
						SaveKey.make({ key: Redacted.make(key), provider }).pipe(
							Command.match({
								onSuccess: ({ modelsSaved }) => KeyFormMessage.SavedKey({ provider, modelsSaved }),
								onFailure: ({ reason }) => KeyFormMessage.FailedKey({ reason }),
							}),
						),
					),
			});
		},
		// The typed key goes as soon as it is saved, so the page holds it no longer.
		SavedKey: ($, { provider, modelsSaved }) =>
			$.evolve({ ...idle, key: () => EMPTY_KEY, keySaved: true })
				.send(PreferencesNoDeps, PreferencesMessage.SavedProvider({ provider }))
				.emit(KeyFormEvents.Saved({ modelsSaved })),
		// A key the provider rejects is an answer about the field, not a failed request (REQ-449-5).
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
		const provider = providerOf(model, h.queries.status);
		const { address, placeholder } = PROVIDERS[provider];
		// Settings opens over the Library, whose welcome section can show the form as well.
		const providerLabelId = `key-provider-${h.props.place}`;
		const rejected = model.keyFieldError === 'invalidKey' ? m.invalidKey(named(provider)) : null;
		const keyError = model.keyFieldError === 'required' ? m.byokRequired() : rejected;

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
									message: failure.message(named(provider)),
									nextStep: failure.next(named(provider)),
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
					h.div.class(styles.field).children(
						h.span.class(styles.label).attr('id', providerLabelId).children(m.providerGroup()),
						Choices(h, {
							id: 'provider',
							labelledBy: providerLabelId,
							value: provider,
							disabled: model.checking,
							choices: AiProviderSchema.literals.map((value) => ({
								value,
								label: named(value).provider,
							})),
							onPick: (value) => KeyFormMessage.PickedProvider({ value }),
						}),
					),
					Field(h, {
						props: { invalid: keyError !== null, described: true },
						view: (field) =>
							field.root(h.div.class(styles.field)).children(
								field.label(h.label.class(styles.label)).children(m.byok()),
								field.control(
									(h.props.place === 'first-run' ? h.input.onMount(FocusOnMount()) : h.input)
										.class(kit.field)
										.attrs({
											type: 'password',
											autocomplete: 'off',
											spellcheck: 'false',
											placeholder: placeholder(),
										})
										.value(Redacted.value(model.key))
										.disabled(model.checking)
										.on('input', ({ value }) =>
											KeyFormMessage.ChangedKey({ key: Redacted.make(value) }),
										),
								),
								field
									.description(h.p.class(styles.hint))
									.children(m.keyHint({ ...named(provider), address })),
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

export const KeyForm = KeyFormNoDeps.pipe(
	Component.provide(Layer.mergeAll(SaveKey.layer, GetSettingsStatus.layer)),
);
