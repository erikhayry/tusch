import { Layer, Option, Redacted, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Head, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Dialog, Field, Select } from 'effect/ui/kit';
import {
	GetSettingsStatus,
	ListModels,
	SaveKey,
	SaveModels,
	type SettingsFailureReason,
	SettingsFailureReasonSchema,
} from '#lib/features/settings/client/settings-api.ts';
import {
	type ModelKind,
	ModelKindSchema,
	type ModelLists,
	SaveModelsInputSchema,
} from '#lib/features/settings/contracts/models.ts';
import { SaveKeyInputSchema } from '#lib/features/settings/contracts/save-key.ts';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { m } from '#lib/paraglide/messages.js';
import { ActivityCard } from '../activity-card/activity-card';
import { PreferencesMessage, PreferencesNoDeps } from '../preferences/preferences';
import { ChoiceGroup } from './choice-group';
import { GlobalInstructions } from './global-instructions';
import styles from './settings.module.css';

const Secret = Schema.Redacted(Schema.String);
const EMPTY_KEY = Redacted.make('');

/** What the key field says under itself: OpenAI's answer, or nothing typed. */
const KeyFieldErrorSchema = Schema.Literals(['required', 'invalidKey']);
/** What the models form says: saved, both needed, or why saving failed. */
const ModelsNoticeSchema = Schema.Union([
	Schema.Literals(['saved', 'missing']),
	SettingsFailureReasonSchema,
]);

export const SettingsMessage = UiSchema.TaggedEnum({
	ChangedKey: { key: Secret },
	SubmittedKey: {},
	SavedKey: { modelsSaved: Schema.Boolean },
	FailedKey: { reason: SettingsFailureReasonSchema },
	CancelledKeyCheck: {},
	OpenedPicker: { kind: ModelKindSchema },
	ClosedPicker: {},
	PickedModel: { kind: ModelKindSchema, model: Schema.String },
	SubmittedModels: {},
	SavedModels: {},
	FailedModels: { reason: SettingsFailureReasonSchema },
	ClosedModelsDialog: {},
	PickedLanguage: { value: Schema.String },
	PickedTheme: { value: Schema.String },
});

const SettingsModel = Schema.Struct({
	key: Secret,
	keyFieldError: Schema.NullOr(KeyFieldErrorSchema),
	/** A failure that isn't about the key itself, such as a rate limit. */
	keyAlert: Schema.NullOr(SettingsFailureReasonSchema),
	checking: Schema.Boolean,
	/** How many key checks have started: the activity card's key, so each starts afresh. */
	keyChecks: Schema.Number,
	keySaved: Schema.Boolean,
	modelsDialog: Schema.Boolean,
	/** The models picked here and not saved yet; a saved one shows until then. */
	picked: Schema.Struct({
		textModel: Schema.NullOr(Schema.String),
		imageModel: Schema.NullOr(Schema.String),
	}),
	openPicker: Schema.NullOr(ModelKindSchema),
	savingModels: Schema.Boolean,
	modelsNotice: Schema.NullOr(ModelsNoticeSchema),
});
type SettingsModel = typeof SettingsModel.Type;

const FAILURE_TEXT: Record<SettingsFailureReason, () => string> = {
	invalidKey: m.invalidKey,
	rateLimited: m.errorRateLimited,
	permission: m.errorPermission,
	provider: m.errorProvider,
	connection: m.errorConnection,
};

const PICKERS: Record<
	ModelKind,
	{ label: () => string; hint: () => string; list: keyof ModelLists }
> = {
	textModel: { label: m.selectTextModel, hint: m.textModelHelp, list: 'text' },
	imageModel: { label: m.selectImageModel, hint: m.imageModelHelp, list: 'image' },
};

const statusOf = (result: AsyncResult.AsyncResult<SettingsStatus, unknown>) =>
	AsyncResult.isSuccess(result) ? result.value : null;

/** The model a picker shows: the one picked here, else the saved one. */
const chosen = (model: SettingsModel, status: SettingsStatus | null, kind: ModelKind) =>
	model.picked[kind] ?? status?.[kind] ?? null;

/** A picker's options: the key's models, with the chosen one even if the list lacks it. */
const optionsOf = (lists: ModelLists | null, kind: ModelKind, current: string | null) => {
	const listed = lists?.[PICKERS[kind].list] ?? [];
	const values = current === null || listed.includes(current) ? listed : [current, ...listed];
	return values.map((value) => ({ value, label: value }));
};

const idle = { checking: false, keyFieldError: null, keyAlert: null } as const;

const LANGUAGES = [
	{ value: 'en', label: () => m.languageEnglish() },
	{ value: 'sv-se', label: () => m.languageSwedish() },
] as const;

const THEMES = [
	{ value: 'system', label: () => m.themeSystem() },
	{ value: 'light', label: () => m.themeLight() },
	{ value: 'dark', label: () => m.themeDark() },
] as const;

/**
 * Settings (`/settings`), four groups that each save on their own (docs/v2/ux-proposal.md,
 * "Settings"). The key goes to the server, which checks it with OpenAI and keeps it where the
 * page can't read it (REQ-028, REQ-029). The instructions stay in this browser (REQ-050).
 * The language and theme apply at once, through the Preferences provider (REQ-294-3,
 * REQ-419).
 */
export const SettingsNoDeps = Html.component({
	name: 'Settings',
	model: SettingsModel,
	message: SettingsMessage,
	queries: {
		status: { query: GetSettingsStatus, args: () => ({}) },
		// Without a key it fails, and the page shows the hint instead, so a failure only shows
		// when a key is saved.
		models: { query: ListModels, args: () => ({}) },
	},
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({
		key: EMPTY_KEY,
		...idle,
		keyChecks: 0,
		keySaved: false,
		modelsDialog: false,
		picked: { textModel: null, imageModel: null },
		openPicker: null,
		savingModels: false,
		modelsNotice: null,
	}),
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
				onNone: () => $.evolve({ keyFieldError: () => 'required' as const, keyAlert: () => null }),
				onSome: ({ key }) =>
					$.evolve({ ...idle, checking: true, keySaved: false, keyChecks: (n) => n + 1 }).run(
						SaveKey.make({ key: Redacted.make(key) }).pipe(
							Command.match({
								onSuccess: ({ modelsSaved }) => SettingsMessage.SavedKey({ modelsSaved }),
								onFailure: ({ reason }) => SettingsMessage.FailedKey({ reason }),
							}),
						),
					),
			});
		},
		// The typed key goes as soon as it is saved, so the page holds it no longer.
		SavedKey: ($, { modelsSaved }) =>
			$.evolve({ ...idle, key: () => EMPTY_KEY, keySaved: true, modelsDialog: !modelsSaved }),
		FailedKey: ($, { reason }) =>
			$.evolve(
				reason === 'invalidKey'
					? { ...idle, keyFieldError: () => 'invalidKey' as const }
					: { ...idle, keyAlert: () => reason },
			),
		CancelledKeyCheck: ($) => $.evolve({ checking: false }).run(Command.interrupt(SaveKey)),
		OpenedPicker: ($, { kind }) => $.evolve({ openPicker: () => kind }),
		ClosedPicker: ($) => $.evolve({ openPicker: () => null }),
		PickedModel: ($, { kind, model }) =>
			$.evolve({
				picked: (picked) => ({ ...picked, [kind]: model }),
				openPicker: () => null,
				modelsNotice: () => null,
			}),
		SubmittedModels: ($) => {
			if ($.model.savingModels) {
				return $.model;
			}
			const status = statusOf($.queries.status);
			const decoded = Schema.decodeUnknownOption(SaveModelsInputSchema)({
				textModel: chosen($.model, status, 'textModel'),
				imageModel: chosen($.model, status, 'imageModel'),
			});
			return Option.match(decoded, {
				onNone: () => $.evolve({ modelsNotice: () => 'missing' as const }),
				onSome: (models) =>
					$.evolve({ savingModels: true, modelsNotice: () => null }).run(
						SaveModels.make({ models }).pipe(
							Command.match({
								onSuccess: () => SettingsMessage.SavedModels(),
								onFailure: ({ reason }) => SettingsMessage.FailedModels({ reason }),
							}),
						),
					),
			});
		},
		SavedModels: ($) =>
			$.evolve({
				savingModels: false,
				modelsDialog: false,
				picked: () => ({ textModel: null, imageModel: null }),
				modelsNotice: () => 'saved' as const,
			}),
		FailedModels: ($, { reason }) => $.evolve({ savingModels: false, modelsNotice: () => reason }),
		ClosedModelsDialog: ($) => $.evolve({ modelsDialog: false, openPicker: () => null }),
		PickedLanguage: ($, { value }) =>
			Option.match(Schema.decodeUnknownOption(LocaleSchema)(value), {
				onNone: () => $.model,
				onSome: (locale) => $.send(PreferencesNoDeps, PreferencesMessage.ChoseLanguage({ locale })),
			}),
		PickedTheme: ($, { value }) =>
			Option.match(Schema.decodeUnknownOption(ThemeChoiceSchema)(value), {
				onNone: () => $.model,
				onSome: (theme) => $.send(PreferencesNoDeps, PreferencesMessage.ChoseTheme({ theme })),
			}),
	},
	head: () => [Head.title(m.settings())],
	view: (h, model) => {
		const status = statusOf(h.queries.status);
		const lists = AsyncResult.isSuccess(h.queries.models) ? h.queries.models.value : null;
		const listsFailed = AsyncResult.isFailure(h.queries.models);

		const picker = (kind: ModelKind, place: 'page' | 'dialog') => {
			const current = chosen(model, status, kind);
			const items = optionsOf(lists, kind, current);
			// One picker of a kind is open at a time: the dialog's while it shows.
			const open = model.openPicker === kind && model.modelsDialog === (place === 'dialog');
			const hintId = `settings-${kind}-hint-${place}`;
			return Select(h, {
				key: `${kind}-${place}`,
				props: {
					open,
					items,
					placeholder: m.chooseModel(),
					...(current !== null && { value: current }),
				},
				onEmit: {
					RequestedOpen: () => SettingsMessage.OpenedPicker({ kind }),
					RequestedClose: () => SettingsMessage.ClosedPicker(),
					Picked: ({ value }) => SettingsMessage.PickedModel({ kind, model: String(value) }),
					Settled: () => undefined,
				},
				view: (select) =>
					h.div
						.class(styles.field)
						.children(
							select.label(h.div.class(styles.label)).children(PICKERS[kind].label()),
							select
								.trigger(
									h.button
										.class(styles.picker)
										.attrs({ type: 'button', 'aria-describedby': hintId }),
								)
								.children(select.value(h.span)),
							h.p.class(styles.hint).attr('id', hintId).children(PICKERS[kind].hint()),
							select
								.positioner(h.div)
								.children(
									select
										.popup(h.div.class(styles.options))
										.children(
											open &&
												items.map((item) =>
													select
														.item({ element: h.div.class(styles.option), value: item.value })
														.children(select.itemText(h.div).children(item.label)),
												),
										),
								),
						),
			});
		};

		const modelsForm = (place: 'page' | 'dialog') =>
			h.form
				.class(styles.form)
				.attr('novalidate', '')
				.on('submit', SettingsMessage.SubmittedModels())
				.children(
					picker('textModel', place),
					picker('imageModel', place),
					model.modelsNotice !== null && model.modelsNotice !== 'saved'
						? h.p
								.class(styles.error)
								.attr('role', 'alert')
								.children(
									model.modelsNotice === 'missing'
										? m.chooseBothModels()
										: FAILURE_TEXT[model.modelsNotice](),
								)
						: null,
					h.button
						.class(styles.button)
						.attr('type', 'submit')
						.disabled(model.savingModels)
						.children(m.saveConfig()),
				);

		const keyError =
			model.keyFieldError === 'required'
				? m.byokRequired()
				: model.keyFieldError === 'invalidKey'
					? m.invalidKey()
					: null;

		const keyGroup = h.section
			.class(styles.group)
			.attr('aria-labelledby', 'settings-key-title')
			.children(
				h.div
					.class(styles.groupHeader)
					.children(
						h.h2
							.class(styles.groupTitle)
							.attr('id', 'settings-key-title')
							.children(m.keyCardTitle()),
						status === null
							? null
							: h.span
									.class(styles.badge)
									.children(status.hasKey ? m.keyBadgeSaved() : m.keyBadgeMissing()),
					),
				status?.hasKey ? h.p.class(styles.hint).children(m.keyStatus()) : null,
				h.form
					.class(styles.form)
					.attr('novalidate', '')
					.on('submit', SettingsMessage.SubmittedKey())
					.children(
						Field(h, {
							props: { invalid: keyError !== null, described: true },
							view: (field) =>
								field.root(h.div.class(styles.field)).children(
									field.label(h.label.class(styles.label)).children(m.byok()),
									field.control(
										h.input
											.class(styles.input)
											.attrs({
												type: 'password',
												autocomplete: 'off',
												spellcheck: 'false',
												placeholder: m.keyPlaceholder(),
											})
											.value(Redacted.value(model.key))
											.disabled(model.checking)
											.on('input', ({ value }) =>
												SettingsMessage.ChangedKey({ key: Redacted.make(value) }),
											),
									),
									field.description(h.p.class(styles.hint)).children(m.keyHint()),
									field.error(h.p.class(styles.error))?.children(keyError),
								),
						}),
						h.button
							.class(styles.button)
							.attr('type', 'submit')
							.disabled(model.checking)
							.children(m.add()),
					),
				// The key check is an AI request like any other, so it shows the one card (REQ-449).
				// Keyed per check, so each starts its clock at 0:00.
				model.checking
					? ActivityCard(h, {
							key: `key-check-${model.keyChecks}`,
							props: {
								activity: { _tag: 'Running', description: m.checkingKeyProgress(), place: 'page' },
							},
							onEmit: {
								Cancelled: () => SettingsMessage.CancelledKeyCheck(),
								TriedAgain: () => undefined,
								Closed: () => undefined,
							},
						})
					: null,
				model.keyAlert === null
					? null
					: h.p.class(styles.error).attr('role', 'alert').children(FAILURE_TEXT[model.keyAlert]()),
				// Always rendered, so a screen reader hears the change (forms.md, "Controls").
				h.p.attr('role', 'status').children(model.keySaved ? m.keyAdded() : ''),
			);

		const modelsGroup = h.section
			.class(styles.group)
			.attr('aria-labelledby', 'settings-models-title')
			.children(
				h.h2.class(styles.groupTitle).attr('id', 'settings-models-title').children(m.config()),
				status === null
					? null
					: status.hasKey
						? [
								listsFailed
									? h.p.class(styles.error).attr('role', 'alert').children(m.modelsUnavailable())
									: null,
								modelsForm('page'),
							]
						: h.p.class(styles.hint).children(m.noKeyModelsHint()),
				h.p.attr('role', 'status').children(model.modelsNotice === 'saved' ? m.modelsSaved() : ''),
			);

		// Busy until the key status answers: every group waits for it.
		const busy = AsyncResult.isInitial(h.queries.status);
		return h.section
			.class(styles.root)
			.attr('aria-busy', busy ? 'true' : 'false')
			.children(
				h.h1(m.settings()),
				AsyncResult.isFailure(h.queries.status)
					? h.p.class(styles.error).attr('role', 'alert').children(m.settingsUnavailable())
					: null,
				keyGroup,
				modelsGroup,
				h.section
					.class(styles.group)
					.attr('aria-labelledby', 'settings-instructions-title')
					.children(
						h.h2
							.class(styles.groupTitle)
							.attr('id', 'settings-instructions-title')
							.children(m.globalInstructions()),
						GlobalInstructions(h, {}),
					),
				ChoiceGroup(h, {
					id: 'language',
					title: m.languageGroup(),
					value: h.reads.preferences.locale,
					choices: LANGUAGES.map(({ value, label }) => ({ value, label: label() })),
					onPick: (value) => SettingsMessage.PickedLanguage({ value }),
				}),
				ChoiceGroup(h, {
					id: 'appearance',
					title: m.appearance(),
					value: h.reads.preferences.theme,
					choices: THEMES.map(({ value, label }) => ({ value, label: label() })),
					onPick: (value) => SettingsMessage.PickedTheme({ value }),
				}),
				Dialog(h, {
					props: { open: model.modelsDialog },
					onEmit: {
						RequestedOpen: () => undefined,
						RequestedClose: () => SettingsMessage.ClosedModelsDialog(),
						Settled: () => undefined,
					},
					view: (dialog) =>
						h.div(
							dialog
								.portal(h.div)
								?.children(
									dialog.backdrop(h.div.class(styles.backdrop)) ?? null,
									dialog
										.popup(h.div.class(styles.dialog))
										.children(
											dialog.title(h.h2.class(styles.groupTitle)).children(m.modelsDialogTitle()),
											dialog.description(h.p.class(styles.hint)).children(m.modelsDialogText()),
											modelsForm('dialog'),
											dialog.close(h.button.class(styles.button)).children(m.later()),
										),
								),
						),
				}),
			);
	},
});

export const Settings = SettingsNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(GetSettingsStatus.layer, ListModels.layer, SaveKey.layer, SaveModels.layer),
	),
);
