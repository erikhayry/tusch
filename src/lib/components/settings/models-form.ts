import { Layer, Option, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Dialog, Select } from 'effect/ui/kit';
import {
	GetSettingsStatus,
	ListModels,
	SaveModels,
	type SettingsFailureReason,
	SettingsFailureReasonSchema,
} from '#lib/features/settings/client/settings-api.ts';
import { named } from '#lib/features/settings/client/saved-provider.ts';
import { listsOf, loadingLists } from './models-lists';
import {
	type ModelKind,
	ModelKindSchema,
	type ModelLists,
	SaveModelsInputSchema,
} from '#lib/features/settings/contracts/models.ts';
import { type AiProvider, OPENAI_PROVIDER } from '#lib/features/settings/contracts/provider.ts';
import type { SettingsStatus } from '#lib/features/settings/contracts/settings-status.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';

/** What the models form says: saved, both needed, or why saving failed. */
const ModelsNoticeSchema = Schema.Union([
	Schema.Literals(['saved', 'missing']),
	SettingsFailureReasonSchema,
]);

/** Where the form is: on Settings, or in the dialog that asks after a new key. */
const PlaceSchema = Schema.Literals(['page', 'dialog']);

export const ModelsFormMessage = UiSchema.TaggedEnum({
	OpenedPicker: { kind: ModelKindSchema },
	ClosedPicker: {},
	PickedModel: { kind: ModelKindSchema, model: Schema.String },
	SubmittedModels: {},
	SavedModels: {},
	FailedModels: { reason: SettingsFailureReasonSchema },
});

/** Told to the owner once the models are saved, so a dialog can close. */
export const ModelsFormEvents = UiSchema.TaggedEnum({ Saved: {} });

const ModelsFormModel = Schema.Struct({
	/** The models picked here and not saved yet; a saved one shows until then. */
	picked: Schema.Struct({
		textModel: Schema.NullOr(Schema.String),
		imageModel: Schema.NullOr(Schema.String),
	}),
	openPicker: Schema.NullOr(ModelKindSchema),
	savingModels: Schema.Boolean,
	modelsNotice: Schema.NullOr(ModelsNoticeSchema),
});
type ModelsFormModel = typeof ModelsFormModel.Type;

const FAILURE_TEXT: Record<SettingsFailureReason, (inputs: { provider: string }) => string> = {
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
const chosen = (model: ModelsFormModel, status: SettingsStatus | null, kind: ModelKind) =>
	model.picked[kind] ?? status?.[kind] ?? null;

/** A picker's options: the key's models, with the chosen one even if the list lacks it. */
const optionsOf = (lists: ModelLists | null, kind: ModelKind, current: string | null) => {
	const listed = lists?.[PICKERS[kind].list] ?? [];
	const values = current === null || listed.includes(current) ? listed : [current, ...listed];
	return values.map((value) => ({ value, label: value }));
};

/**
 * The text and image model pickers, saved together (REQ-030). Each picker says what its
 * model is used for. The lists are the key's models; without them the form still works and
 * says so (REQ-031).
 */
export const ModelsFormNoDeps = Html.component({
	name: 'ModelsForm',
	props: Schema.Struct({ place: PlaceSchema }),
	model: ModelsFormModel,
	message: ModelsFormMessage,
	events: ModelsFormEvents,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
	queries: {
		status: { query: GetSettingsStatus, args: () => ({}) },
		models: { query: ListModels, args: () => ({}) },
	},
}).make({
	init: () => ({
		picked: { textModel: null, imageModel: null },
		openPicker: null,
		savingModels: false,
		modelsNotice: null,
	}),
	update: {
		// A picker opens only once the lists are in: the Kit places its popup once, as it opens (#1140).
		OpenedPicker: ($, { kind }) =>
			loadingLists($.queries.models) ? $.model : $.evolve({ openPicker: () => kind }),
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
								onSuccess: () => ModelsFormMessage.SavedModels(),
								onFailure: ({ reason }) => ModelsFormMessage.FailedModels({ reason }),
							}),
						),
					),
			});
		},
		SavedModels: ($) =>
			$.evolve({
				savingModels: false,
				picked: () => ({ textModel: null, imageModel: null }),
				modelsNotice: () => 'saved' as const,
			}).emit(ModelsFormEvents.Saved()),
		FailedModels: ($, { reason }) => $.evolve({ savingModels: false, modelsNotice: () => reason }),
	},
	view: (h, model) => {
		const status = statusOf(h.queries.status);
		const lists = listsOf(h.queries.models);
		const loading = loadingLists(h.queries.models);
		const place = h.props.place;

		const picker = (kind: ModelKind) => {
			const current = chosen(model, status, kind);
			const items = optionsOf(lists, kind, current);
			const open = model.openPicker === kind;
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
					RequestedOpen: () => ModelsFormMessage.OpenedPicker({ kind }),
					RequestedClose: () => ModelsFormMessage.ClosedPicker(),
					Picked: ({ value }) => ModelsFormMessage.PickedModel({ kind, model: String(value) }),
					Settled: () => undefined,
				},
				view: (select) =>
					h.div
						.class(styles.field)
						.children(
							select.label(h.div.class(styles.label)).children(PICKERS[kind].label()),
							select
								.trigger(
									h.button.class(kit.field).attrs({ type: 'button', 'aria-describedby': hintId }),
								)
								.children(loading ? h.span.children(m.loadingModels()) : select.value(h.span)),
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

		const saved = model.modelsNotice === 'saved' ? m.modelsSaved() : '';
		const noticeText = (notice: Exclude<typeof model.modelsNotice, null | 'saved'>) =>
			notice === 'missing'
				? m.chooseBothModels()
				: FAILURE_TEXT[notice](named(status?.provider ?? OPENAI_PROVIDER));
		return h.div.class(styles.stack).children(
			// Without a key the lists fail; the owner shows this form only once a key is saved.
			AsyncResult.isFailure(h.queries.models)
				? h.p.class(styles.error).attr('role', 'alert').children(m.modelsUnavailable())
				: null,
			h.form
				.class(styles.form)
				.attr('novalidate', '')
				.on('submit', ModelsFormMessage.SubmittedModels())
				.children(
					picker('textModel'),
					picker('imageModel'),
					model.modelsNotice !== null && model.modelsNotice !== 'saved'
						? h.p.class(styles.error).attr('role', 'alert').children(noticeText(model.modelsNotice))
						: null,
					h.button
						.class(kit.primary)
						.attr('type', 'submit')
						.disabled(model.savingModels)
						.children(m.saveConfig()),
				),
			// Says the save started and how it ended, each once (REQ-041, REQ-043).
			h.p.attr('role', 'status').children(model.savingModels ? m.loadingSaveSettings() : saved),
		);
	},
});

const ModelsForm = ModelsFormNoDeps.pipe(
	Component.provide(Layer.mergeAll(GetSettingsStatus.layer, ListModels.layer, SaveModels.layer)),
);

/**
 * The dialog that asks for models right after a key is saved, when none are saved yet
 * "Later" closes it; saving closes it too.
 */
export const ModelsDialog = <M>(
	h: Html.H<M>,
	options: { readonly open: boolean; readonly onClose: () => M },
) =>
	Dialog(h, {
		// New comic draws it inside its own dialog: the two need telling apart.
		key: 'models-dialog',
		props: { open: options.open },
		onEmit: {
			RequestedOpen: () => undefined,
			RequestedClose: options.onClose,
			Settled: () => undefined,
		},
		view: (dialog) =>
			h.div(
				dialog
					.portal(h.div)
					?.children(
						dialog.backdrop(h.div.class(surface.backdrop)) ?? null,
						dialog
							.popup(h.div.class(surface.dialog))
							.children(
								dialog.title(h.h2.class(styles.groupTitle)).children(m.modelsDialogTitle()),
								dialog.description(h.p.class(styles.hint)).children(m.modelsDialogText()),
								ModelsForm(h, { props: { place: 'dialog' }, onEmit: { Saved: options.onClose } }),
								dialog.close(h.button.class(kit.button)).children(m.later()),
							),
					),
			),
	});

/** The models form on Settings; another provider's starts with nothing picked. */
export const ModelsOnPage = <M>(h: Html.H<M>, provider: AiProvider) =>
	ModelsForm(h, { key: provider, props: { place: 'page' } });
