import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Router, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GetSettingsStatus } from '#lib/features/settings/client/settings-api.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { KeyForm } from '../settings/key-form';
import { ModelsDialog } from '../settings/models-form';
import styles from './first-run.module.css';
import kit from '../kit/controls.module.css';

const Navigation = Router.navigable(AppRoute);

/** The composer, with the cursor in its source field. */
const openComposer = Navigation.Composer.push({ search: { from: 'first-run' } }).pipe(
	Command.asNoop,
);

export const FirstRunMessage = UiSchema.TaggedEnum({
	ChoseAi: {},
	SavedKey: { modelsSaved: Schema.Boolean },
	ClosedModelsDialog: {},
});

/**
 * The first run, on the empty Library (docs/v2/ux-proposal.md, "First run and settings"): two
 * equal ways to start, and neither sends the user to Settings (REQ-234-1). "Make a comic with
 * AI" opens the key step in place when no key is saved; once the key is saved, and the models
 * chosen or put off, the composer opens (REQ-234-3, REQ-480-1). It shows until the first comic
 * exists (REQ-234-2).
 */
export const FirstRunNoDeps = Html.component({
	name: 'FirstRun',
	model: Schema.Struct({ keyStep: Schema.Boolean, modelsDialog: Schema.Boolean }),
	message: FirstRunMessage,
	queries: { status: { query: GetSettingsStatus, args: () => ({}) } },
	// For whether AI is used, and so a language switch redraws it (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ keyStep: false, modelsDialog: false }),
	update: {
		// With a key saved there is nothing to set up. Until the status answers, the key step
		// shows: saving a key again does no harm.
		ChoseAi: ($) =>
			AsyncResult.isSuccess($.queries.status) && $.queries.status.value.hasKey
				? $.run(openComposer)
				: $.evolve({ keyStep: true }),
		SavedKey: ($, { modelsSaved }) =>
			modelsSaved ? $.run(openComposer) : $.evolve({ modelsDialog: true }),
		ClosedModelsDialog: ($) => $.evolve({ modelsDialog: false }).run(openComposer),
	},
	view: (h, model) => {
		const { ai } = h.reads.preferences;
		return h.section
			.class(styles.root)
			.attr('aria-labelledby', 'first-run-title')
			.children(
				h.h2.class(styles.title).attr('id', 'first-run-title').children(m.welcomeHeading()),
				h.p.children(ai ? m.welcomeSentence() : m.welcomeSentenceNoAi()),
				// With AI switched off there is one way (#1028). The two ways have equal weight: the same size, look and place (REQ-234-1).
				h.div.class(styles.paths).children(
					ai
						? h.div.class(styles.path).children(
								h.button
									.class(kit.primary, styles.pathAction)
									.attrs({
										type: 'button',
										'aria-expanded': model.keyStep ? 'true' : 'false',
										'aria-controls': 'first-run-key',
										'aria-describedby': 'first-run-ai-hint',
									})
									.on('click', FirstRunMessage.ChoseAi())
									.children(m.makeWithAi()),
								h.p.class(styles.hint).attr('id', 'first-run-ai-hint').children(m.makeWithAiHint()),
							)
						: null,
					h.div.class(styles.path).children(
						h.a
							.class(kit.primary, styles.pathAction)
							.attrs({
								href: AppRoute.Composer.href(),
								'aria-describedby': 'first-run-write-hint',
							})
							.children(m.writeYourself()),
						h.p
							.class(styles.hint)
							.attr('id', 'first-run-write-hint')
							.children(m.writeYourselfHint()),
					),
				),
				h.div
					.class(styles.keyStep)
					.attr('id', 'first-run-key')
					.attr('hidden', ai && model.keyStep ? undefined : '')
					.children(
						ai && model.keyStep
							? [
									h.h3.class(styles.keyTitle).children(m.keyStepTitle()),
									KeyForm(h, {
										props: { place: 'first-run' },
										onEmit: {
											Saved: ({ modelsSaved }) => FirstRunMessage.SavedKey({ modelsSaved }),
										},
									}),
								]
							: null,
					),
				ModelsDialog(h, {
					open: model.modelsDialog,
					onClose: () => FirstRunMessage.ClosedModelsDialog(),
				}),
			);
	},
});

export const FirstRun = FirstRunNoDeps.pipe(Component.provide(GetSettingsStatus.layer));
