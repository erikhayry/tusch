import { Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Dialog, Switch } from 'effect/ui/kit';
import { GetSettingsStatus } from '#lib/features/settings/client/settings-api.ts';
import { LocaleSchema } from '#lib/features/settings/contracts/language.ts';
import { ThemeChoiceSchema } from '#lib/features/settings/contracts/theme.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { dressesForStyle, PreferencesMessage, PreferencesNoDeps } from '../preferences/preferences';
import { AiLoop } from './ai-loop';
import { ChoiceGroup } from './choice-group';
import { GlobalInstructions } from './global-instructions';
import { KeyForm } from './key-form';
import { ModelsDialog, ModelsOnPage } from './models-form';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

export const SettingsMessage = UiSchema.TaggedEnum({
	SavedKey: { modelsSaved: Schema.Boolean },
	ClosedModelsDialog: {},
	PickedLanguage: { value: Schema.String },
	PickedTheme: { value: Schema.String },
	ToggledStyleLook: { on: Schema.Boolean },
	Closed: {},
});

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
 * Settings (`/settings`), a dialog over the screen it was opened from (#793), with four groups that each save on their own (docs/v2/ux-proposal.md,
 * "Settings"). The key goes to the server, which checks it with OpenAI and keeps it where the
 * page can't read it (REQ-028, REQ-029). The instructions stay in this browser (REQ-050).
 * The language and theme apply at once, through the Preferences provider (REQ-294-3,
 * REQ-419).
 */
export const SettingsNoDeps = Html.component({
	name: 'Settings',
	/** Where Close and Escape go: the screen Settings was opened over, or the library. */
	props: Schema.Struct({ returnTo: AppRoute }),
	model: Schema.Struct({ modelsDialog: Schema.Boolean }),
	message: SettingsMessage,
	queries: { status: { query: GetSettingsStatus, args: () => ({}) } },
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ modelsDialog: false }),
	update: {
		// Models are asked for right after a key only when none are saved (REQ-480-2, REQ-480-3).
		SavedKey: ($, { modelsSaved }) => $.evolve({ modelsDialog: !modelsSaved }),
		ClosedModelsDialog: ($) => $.evolve({ modelsDialog: false }),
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
		ToggledStyleLook: ($, { on }) =>
			$.send(PreferencesNoDeps, PreferencesMessage.ChoseStyleLook({ on })),
		Closed: ($) => $.run(Router.replace(AppRoute, $.props.returnTo).pipe(Command.asNoop)),
	},
	head: () => [Head.title(m.settings())],
	view: (h, model) => {
		const status = AsyncResult.isSuccess(h.queries.status) ? h.queries.status.value : null;

		const keyGroup = h.section
			.class(styles.group)
			.attr('aria-labelledby', 'settings-key-title')
			.children(
				h.div
					.class(styles.groupHeader)
					.children(
						h.h3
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
				KeyForm(h, {
					props: { autofocus: false },
					onEmit: { Saved: ({ modelsSaved }) => SettingsMessage.SavedKey({ modelsSaved }) },
				}),
			);

		const modelsGroup = h.section
			.class(styles.group)
			.attr('aria-labelledby', 'settings-models-title')
			.children(
				h.h3.class(styles.groupTitle).attr('id', 'settings-models-title').children(m.config()),
				status === null
					? null
					: status.hasKey
						? ModelsOnPage(h)
						: h.p.class(styles.hint).children(m.noKeyModelsHint()),
			);

		// Busy until the key status answers: every group waits for it.
		const busy = AsyncResult.isInitial(h.queries.status);
		const groups = h.div
			.class(styles.root)
			.attr('aria-busy', busy ? 'true' : 'false')
			.children(
				AsyncResult.isFailure(h.queries.status)
					? h.p.class(styles.error).attr('role', 'alert').children(m.settingsUnavailable())
					: null,
				keyGroup,
				modelsGroup,
				h.section
					.class(styles.group)
					.attr('aria-labelledby', 'settings-instructions-title')
					.children(
						h.h3
							.class(styles.groupTitle)
							.attr('id', 'settings-instructions-title')
							.children(m.globalInstructions()),
						GlobalInstructions(h, {}),
					),
				h.section
					.class(styles.group)
					.attr('aria-labelledby', 'settings-ai-loop-title')
					.children(
						h.h3
							.class(styles.groupTitle)
							.attr('id', 'settings-ai-loop-title')
							.children(m.aiLoopGroup()),
						AiLoop(h, {}),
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
				// The editor's look for the comic's style (#827): one switch, on from the start.
				Switch(h, {
					props: { checked: dressesForStyle(h.reads.preferences) },
					onToggle: () =>
						SettingsMessage.ToggledStyleLook({ on: !dressesForStyle(h.reads.preferences) }),
					view: (parts) =>
						h.div.class(styles.field).children(
							h.label.class(styles.switchRow).children(
								parts
									.root(h.button.class(kit.switch))
									.attr('aria-describedby', 'settings-style-look-hint')
									.children(parts.thumb(h.span.class(kit.thumb))),
								m.styleLook(),
							),
							h.p
								.class(styles.hint)
								.attr('id', 'settings-style-look-hint')
								.children(m.styleLookHint()),
						),
				}),
				// Opens over Settings, and focus comes back to it (REQ-480-1).
				h.div.class(styles.dialogHost).children(
					ModelsDialog(h, {
						open: model.modelsDialog,
						onClose: () => SettingsMessage.ClosedModelsDialog(),
					}),
				),
			);

		// Close and Escape go back to the screen underneath; a press outside asks nothing.
		return Dialog(h, {
			props: { open: true, disablePointerDismissal: true },
			onEmit: {
				RequestedOpen: () => undefined,
				RequestedClose: () => SettingsMessage.Closed(),
				Settled: () => undefined,
			},
			view: (dialog) =>
				h.div(
					dialog
						.portal(h.div)
						?.children(
							dialog.backdrop(h.div.class(kit.backdrop)) ?? null,
							dialog
								.popup(h.div.class(styles.dialog))
								.children(
									h.div
										.class(styles.top)
										.children(
											dialog.title(h.h2.class(styles.title)).children(m.settings()),
											dialog.close(h.button.class(kit.button)).children(m.close()),
										),
									groups,
								),
						),
				),
		});
	},
});

export const Settings = SettingsNoDeps.pipe(Component.provide(GetSettingsStatus.layer));
