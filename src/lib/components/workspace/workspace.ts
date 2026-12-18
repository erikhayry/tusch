import { Layer, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Drawer, makeTabs } from 'effect/ui/kit';
import { BoxLooksForm } from '../comic-details/box-looks-form';
import { ComicFacts } from '../comic-details/comic-facts';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic } from '#lib/features/comics/client/rename-comic.ts';
import { SetImageFormat } from '#lib/features/comics/client/set-image-format.ts';
import { DeletePanel } from '#lib/features/panels/client/delete-panel.ts';
import { ComicTitleSchema } from '#lib/features/comics/contracts/rename-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	COVER_ID,
	ComicSchema,
	type ImageFormat,
	ImageFormatSchema,
	type Panel,
} from '#lib/types/comic.ts';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { DownloadComic } from '../reader/download-comic';
import { shareActionOf, shareMenu } from '../share-menu/share-menu';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ChoiceGroup } from '../settings/choice-group';
import { CastTab } from './cast-tab';
import { PanelImage } from './panel-image';
import { PanelText } from './panel-text';
import {
	type ComicKind,
	hrefOf,
	type InspectorTab,
	InspectorTabSchema,
	inspectorTabOf,
	kindOf,
	panelPlace,
	SelectionSchema,
	selectionKey,
	tabFor,
	type ViewTab,
	ViewTabSchema,
} from './selection';
import { stageImage } from './stage-image';
import { Storyboard, StoryboardFocusSchema } from './storyboard';
import { AddCharacterForm } from './add-character';
import { panelsNeedingImage } from './needs-image';
import styles from './workspace.module.css';

const KIND_LABELS: Record<ComicKind, () => string> = {
	generated: m.comicKindGenerated,
	strip: m.comicKindStrip,
	written: m.comicKindWritten,
};

/** The image formats, by the names the composer gives them (REQ-103-1). */
const IMAGE_FORMATS: ReadonlyArray<{ value: ImageFormat; label: () => string }> = [
	{ value: 'both', label: m.imageFormatBoth },
	{ value: 'portrait', label: m.imageFormatPortrait },
	{ value: 'landscape', label: m.imageFormatLandscape },
];

const InspectorTabs = makeTabs({ value: InspectorTabSchema });
const TABS: ReadonlyArray<{ value: InspectorTab; label: () => string }> = [
	{ value: 'panel', label: m.inspectorPanel },
	{ value: 'cast', label: m.inspectorCast },
];

// On a narrow screen the regions become these three tabs (docs/v2/ux-proposal.md, "Narrow
// screens"). Their panels are the regions themselves, which stay drawn at every width, so
// the list sets `data-view` and the stylesheet shows the one picked.
const ViewTabs = makeTabs({ value: ViewTabSchema });
const VIEW_TABS: ReadonlyArray<{ value: ViewTab; label: () => string }> = [
	{ value: 'pages', label: m.pagesTab },
	{ value: 'panel', label: m.inspectorPanel },
	{ value: 'cast', label: m.inspectorCast },
];

const Navigation = Router.navigable(AppRoute);

const TitleField = Html.ref('Workspace.titleField', 'input');
const DeletePanelButton = Html.ref('Workspace.deletePanel', 'button');
const EditTitleButton = Html.ref('Workspace.editTitle', 'button');
const focusTitleField = HtmlCommand.focus(TitleField, () => Component.noop);
const focusEditTitle = HtmlCommand.focus(EditTitleButton, () => Component.noop);

/** The workspace's Share and export menu: the file to read and the backup. */
const SHARE_ACTIONS = ['file', 'backup'] as const;

export const WorkspaceMessage = UiSchema.TaggedEnum({
	StartedEditingTitle: {},
	ChangedTitle: { text: Schema.String },
	SubmittedTitle: {},
	CancelledTitle: {},
	RenamedComic: {},
	FailedRename: {},
	PickedTab: { tab: ViewTabSchema },
	Drawing: { panelId: Schema.NullOr(Schema.String) },
	OpenedDetails: {},
	ClosedDetails: {},
	OpenedShare: {},
	ClosedShare: {},
	PickedShare: { value: Schema.String },
	PickedImageFormat: { value: Schema.String },
	SavedImageFormat: {},
	FailedImageFormat: {},
	AskedDeletePanel: {},
	CancelledDeletePanel: {},
	ConfirmedDeletePanel: {},
	MovedAway: { panelId: Schema.String, focus: Schema.String },
	DeletedPanel: { focus: Schema.String },
	FailedDeletePanel: {},
});

/** What the image format's status line says after a pick. */
const FormatStatusSchema = Schema.Literals(['saved', 'notSaved']);

/** Why the title field is marked: nothing typed, or the write failed. */
const TitleErrorSchema = Schema.Literals(['empty', 'notSaved']);

const WorkspaceModel = Schema.Struct({
	editingTitle: Schema.Boolean,
	draftTitle: Schema.String,
	titleError: Schema.NullOr(TitleErrorSchema),
	/** The tab picked here; a new selection opens its own (see `tabFor`). */
	tab: ViewTabSchema,
	/** The panel whose image is being drawn, marked in the storyboard (REQ-301-4). */
	drawing: Schema.NullOr(Schema.String),
	/** The Comic details sheet is open (docs/v2/ux-proposal.md, "Comic details"). */
	details: Schema.Boolean,
	/** The Share and export menu is open. */
	shareOpen: Schema.Boolean,
	/** The format picked, shown at once while its write and the refetch run. */
	pickedFormat: Schema.NullOr(ImageFormatSchema),
	formatStatus: Schema.NullOr(FormatStatusSchema),
	/** "Delete panel" asks first, for this panel (REQ-323-5). */
	deleting: Schema.NullOr(Schema.String),
	deleteFailed: Schema.Boolean,
	/** The storyboard thumbnail to focus once a panel is gone (REQ-225-4). */
	focus: Schema.NullOr(StoryboardFocusSchema),
});

/** The image format's status line, always here so a screen reader hears each change. */
const formatStatus = <M>(h: Html.H<M>, status: typeof FormatStatusSchema.Type | null) => {
	const line = h.p.attr('role', 'status');
	switch (status) {
		case 'saved':
			return line.class(styles.hint).children(m.imageFormatSaved());
		case 'notSaved':
			return line.class(styles.error).children(m.imageFormatNotSaved());
		case null:
			return line;
	}
};

/**
 * The comic's workspace (docs/v2/ux-proposal.md, "Comic workspace"): a top bar, the
 * storyboard, the stage and the inspector, all drawn from the one comic. The App keys it
 * by the comic, so moving between panels keeps the title being edited and the tab picked.
 */
export const WorkspaceNoDeps = Html.component({
	name: 'Workspace',
	props: Schema.Struct({
		title: Schema.String,
		comic: ComicSchema,
		selection: SelectionSchema,
		/** It was just imported from a file of a comic the library had: it is a copy (REQ-493-2). */
		importedCopy: Schema.Boolean,
		/** Page mode's Delete page, for the storyboard to finish (#721). */
		deletePage: Schema.NullOr(Schema.Number),
	}),
	model: WorkspaceModel,
	message: WorkspaceMessage,
	// Read only so a language switch redraws it in the new language (REQ-444-2).
	reads: { preferences: PreferencesNoDeps },
}).make({
	// A new selection opens the tab it belongs in: a character the Cast tab, else the Panel tab.
	onPropsChange: (props, previous) =>
		selectionKey(props.selection) === selectionKey(previous.selection)
			? undefined
			: WorkspaceMessage.PickedTab({ tab: tabFor(props.selection) }),
	init: ($) => ({
		editingTitle: false,
		draftTitle: '',
		titleError: null,
		tab: tabFor($.props.selection),
		drawing: null,
		details: false,
		shareOpen: false,
		pickedFormat: null,
		formatStatus: null,
		deleting: null,
		deleteFailed: false,
		focus: null,
	}),
	update: {
		StartedEditingTitle: ($) =>
			$.evolve({
				editingTitle: true,
				draftTitle: $.props.comic.title,
				titleError: () => null,
			}).run(focusTitleField),
		ChangedTitle: ($, { text }) => $.evolve({ draftTitle: text, titleError: () => null }),
		// Enter saves; spaces around the title go, and an empty one is refused (REQ-398).
		SubmittedTitle: ($) => {
			const title = Schema.decodeUnknownOption(ComicTitleSchema)($.model.draftTitle);
			if (title._tag === 'None') {
				return $.evolve({ titleError: () => 'empty' as const }).run(focusTitleField);
			}
			return $.run(
				RenameComic.make({ comicId: $.props.comic.id, title: title.value }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.RenamedComic(),
						onFailure: () => WorkspaceMessage.FailedRename(),
					}),
					// The new title is in the comic before the field closes, so it never flashes back.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		CancelledTitle: ($) =>
			$.evolve({ editingTitle: false, titleError: () => null }).run(focusEditTitle),
		RenamedComic: ($) =>
			$.evolve({ editingTitle: false, titleError: () => null }).run(focusEditTitle),
		FailedRename: ($) => $.evolve({ titleError: () => 'notSaved' as const }),
		PickedTab: ($, { tab }) => $.evolve({ tab }),
		Drawing: ($, { panelId }) => $.evolve({ drawing: () => panelId }),
		OpenedDetails: ($) =>
			$.evolve({ details: true, pickedFormat: () => null, formatStatus: () => null }),
		ClosedDetails: ($) => $.evolve({ details: false }),
		OpenedShare: ($) => $.evolve({ shareOpen: true }),
		ClosedShare: ($) => $.evolve({ shareOpen: false }),
		PickedShare: ($, { value }) => {
			const closed = $.evolve({ shareOpen: false });
			const { title, comic } = $.props;
			const action = shareActionOf(value);
			if (action._tag === 'None') {
				return closed;
			}
			return action.value === 'backup'
				? closed.run(ExportComic.make({ title, comic }))
				: closed.run(DownloadComic.make({ title, comic }));
		},
		// A pick applies at once, with no Save button, as Settings' choices do (REQ-103-1).
		PickedImageFormat: ($, { value }) => {
			const format = Schema.decodeUnknownOption(ImageFormatSchema)(value);
			const shown = $.model.pickedFormat ?? $.props.comic.imageFormat ?? 'both';
			if (format._tag === 'None' || format.value === shown) {
				return $.model;
			}
			return $.evolve({ pickedFormat: () => format.value, formatStatus: () => null }).run(
				SetImageFormat.make({ comicId: $.props.comic.id, imageFormat: format.value }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.SavedImageFormat(),
						onFailure: () => WorkspaceMessage.FailedImageFormat(),
					}),
					// The pick shows as the comic's format before the status says it is saved.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		SavedImageFormat: ($) => $.evolve({ formatStatus: () => 'saved' as const }),
		// The choice goes back to the format the comic still has.
		FailedImageFormat: ($) =>
			$.evolve({ pickedFormat: () => null, formatStatus: () => 'notSaved' as const }),
		AskedDeletePanel: ($) => {
			const { selection } = $.props;
			return selection._tag === 'Panel'
				? $.evolve({ deleting: () => selection.panelId, deleteFailed: () => false })
				: $.model;
		},
		CancelledDeletePanel: ($) =>
			$.evolve({ deleting: () => null }).run(
				HtmlCommand.focus(DeletePanelButton, () => Component.noop),
			),
		/**
		 * The stage moves first, to the panel before it, else the one after, else the cover; then
		 * the panel goes. Deleting first would leave the address naming a panel that is gone.
		 */
		ConfirmedDeletePanel: ($) => {
			const { comic } = $.props;
			const panelId = $.model.deleting;
			const place = panelId === null ? null : panelPlace(comic, panelId);
			if (panelId === null || place === null) {
				return $.evolve({ deleting: () => null });
			}
			const opens = place.previous ?? place.next;
			// Focus goes to the panel that takes its number, else the one before (REQ-225-4).
			const focus = (place.next ?? place.previous)?.id ?? 'cover';
			const move = opens
				? Navigation.Panel.push({ params: { comicId: comic.id, panelId: opens.id } })
				: Navigation.Comic.push({ params: { comicId: comic.id } });
			return $.evolve({ deleting: () => null }).run(
				move.pipe(Command.as(WorkspaceMessage.MovedAway({ panelId, focus }))),
			);
		},
		MovedAway: ($, { panelId, focus }) =>
			$.run(
				DeletePanel.make({ comicId: $.props.comic.id, panelId }).pipe(
					Command.match({
						onSuccess: () => WorkspaceMessage.DeletedPanel({ focus }),
						onFailure: () => WorkspaceMessage.FailedDeletePanel(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			),
		DeletedPanel: ($, { focus }) =>
			$.evolve({
				focus: (previous) => ({ target: focus, seq: (previous?.seq ?? 0) + 1 }),
			}),
		FailedDeletePanel: ($) => $.evolve({ deleteFailed: () => true }),
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const { comic, selection, title } = h.props;
		// The top bar: the title, editable in place, what kind of comic it is, and Read.
		const titleError =
			model.titleError === 'empty'
				? m.titleRequired()
				: model.titleError === 'notSaved'
					? m.titleNotSaved()
					: null;
		const titleArea = model.editingTitle
			? h.form
					.class(styles.titleForm)
					.attr('novalidate', '')
					.on('submit', WorkspaceMessage.SubmittedTitle())
					.children(
						h.label.class(styles.label).attr('for', 'workspace-title').children(m.titleLabel()),
						h.input
							.class(styles.titleInput)
							.attrs({
								id: 'workspace-title',
								type: 'text',
								autocomplete: 'off',
								'aria-invalid': titleError === null ? 'false' : 'true',
								...(titleError !== null && { 'aria-describedby': 'workspace-title-error' }),
							})
							.ref(TitleField)
							.value(model.draftTitle)
							.on('input', ({ value }) => WorkspaceMessage.ChangedTitle({ text: value }))
							// Escape abandons the change (REQ-398-3).
							.on('keydown', ({ key }) =>
								key === 'Escape' ? WorkspaceMessage.CancelledTitle() : undefined,
							),
						h.button.class(styles.button).attr('type', 'submit').children(m.saveTitle()),
						h.button
							.class(styles.button)
							.attr('type', 'button')
							.on('click', WorkspaceMessage.CancelledTitle())
							.children(m.cancel()),
						titleError === null
							? null
							: h.p.class(styles.error).attr('id', 'workspace-title-error').children(titleError),
					)
			: h.div
					.class(styles.titleRow)
					.children(
						h.h1.class(styles.title).children(title),
						h.button
							.class(styles.button)
							.attr('type', 'button')
							.ref(EditTitleButton)
							.on('click', WorkspaceMessage.StartedEditingTitle())
							.children(m.editTitle()),
					);

		// Comic details: what was fixed when the comic was made, then what can still change: the
		// image format (REQ-103-1) and the looks of its boxes (REQ-498).
		const details = Drawer(h, {
			props: { open: model.details, swipeDirection: 'down' },
			onEmit: {
				RequestedOpen: () => WorkspaceMessage.OpenedDetails(),
				RequestedClose: () => WorkspaceMessage.ClosedDetails(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div.class(styles.detailsHost).children(
					drawer.trigger(h.button.class(styles.button)).children(m.comicDetails()),
					drawer.portal(h.div)?.children(
						drawer.backdrop(h.div.class(styles.sheetBackdrop)),
						drawer.viewport(h.div.class(styles.sheetViewport)).children(
							drawer.popup(h.div.class(styles.sheet)).children(
								drawer.title(h.h2.class(styles.heading)).children(m.comicDetails()),
								drawer.content(h.div.class(styles.sheetContent)).children(
									ComicFacts(h, { key: 'facts', props: { comic } }),
									ChoiceGroup(h, {
										id: 'image-format',
										title: m.imageFormat(),
										value: model.pickedFormat ?? comic.imageFormat ?? 'both',
										choices: IMAGE_FORMATS.map(({ value, label }) => ({
											value,
											label: label(),
										})),
										onPick: (value) => WorkspaceMessage.PickedImageFormat({ value }),
									}),
									formatStatus(h, model.formatStatus),
									BoxLooksForm(h, { key: 'looks', props: { comic } }),
								),
								drawer.close(h.button.class(styles.button)).children(m.close()),
							),
						),
					),
				),
		});

		const topBar = h.div.class(styles.topBar).children(
			titleArea,
			h.span.class(styles.badge).children(KIND_LABELS[kindOf(comic)]()),
			details,
			// Printing belongs to the Reader, which prints the comic, not the editor (REQ-89).
			shareMenu(h, {
				key: 'share',
				open: model.shareOpen,
				actions: SHARE_ACTIONS,
				trigger: m.shareAndExport(),
				triggerClass: styles.button,
				onOpen: () => WorkspaceMessage.OpenedShare(),
				onClose: () => WorkspaceMessage.ClosedShare(),
				onPick: (value) => WorkspaceMessage.PickedShare({ value }),
			}),
			h.a
				.class(styles.action)
				.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
				.children(m.read()),
			// A new comic with these characters, in the composer (REQ-499-1).
			h.a
				.class(styles.action)
				.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
				.children(m.newEpisode()),
			h.props.importedCopy ? h.p.attr('role', 'status').children(m.importedCopy()) : null,
		);

		const storyboard = Storyboard(h, {
			key: 'storyboard',
			props: {
				comic,
				selection,
				drawing: model.drawing,
				focus: model.focus,
				deletePage: h.props.deletePage,
			},
		});

		const panelStage = (panel: Panel) => {
			const place = panelPlace(comic, panel.id);
			if (!place) {
				return null;
			}
			// At the ends, the move is shown and marked disabled, so the bar keeps its shape.
			const move = (target: Panel | null, label: string) =>
				target === null
					? h.a
							.class(styles.action)
							.attrs({ role: 'link', 'aria-disabled': 'true' })
							.children(label)
					: h.a
							.class(styles.action)
							.attr('href', hrefOf(comic.id, { _tag: 'Panel', panelId: target.id }))
							.children(label);
			return h.div
				.class(styles.moves)
				.children(move(place.previous, m.previousPanel()), move(place.next, m.nextPanel()));
		};

		const character =
			selection._tag === 'Character'
				? comic.characters.find(({ id }) => id === selection.characterId)
				: undefined;
		const panel =
			selection._tag === 'Panel'
				? comic.panels.find(({ id }) => id === selection.panelId)
				: undefined;

		const shown = panel ? panelPlace(comic, panel.id) : null;
		const coverStage = selection._tag === 'Cover' && comic.layout !== 'strip';
		const stage = h.section
			.class(styles.stage)
			.attr('aria-labelledby', 'workspace-stage')
			.children(
				// The panel's place above its title; an untitled panel is named by its number (REQ-298-1).
				shown
					? h.p
							.class(styles.position)
							.children(m.panelOfTotal({ number: shown.number, total: shown.total }))
					: null,
				h.h2
					.class(styles.heading)
					.attr('id', 'workspace-stage')
					.children(
						shown
							? shown.panel.editorialTitle.trim() || m.panelNumber({ number: shown.number })
							: (character?.name ?? m.cover()),
					),
				// Always here, in the same place, so a panel's image request runs on while the user
				// moves around the comic (REQ-301-4).
				PanelImage(h, {
					key: 'panel-image',
					props: { comic, panelId: panel?.id ?? (coverStage ? COVER_ID : null) },
					onEmit: { Drawing: ({ panelId }) => WorkspaceMessage.Drawing({ panelId }) },
				}),
				// A strip has no cover to make (REQ-583): its cover entry shows the empty frame.
				panel
					? panelStage(panel)
					: character || coverStage
						? null
						: stageImage(h, comic.cover, m.noCoverImage()),
			);

		// Delete panel sits at the bottom, and asks first (docs/v2/ux-proposal.md, "Inspector").
		const deletePanel = (number: number) =>
			h.div.class(styles.deleteArea).children(
				h.button
					.class(styles.danger)
					.ref(DeletePanelButton)
					.attr('type', 'button')
					.on('click', WorkspaceMessage.AskedDeletePanel())
					.children(m.deletePanel()),
				model.deleteFailed
					? h.p.class(styles.error).attr('role', 'alert').children(m.panelNotDeleted())
					: null,
				confirmDialog(h, {
					open: model.deleting !== null,
					title: m.deletePanelTitle({ number }),
					description: m.deletePanelDescription(),
					confirm: m.deletePanel(),
					onCancel: () => WorkspaceMessage.CancelledDeletePanel(),
					onConfirm: WorkspaceMessage.ConfirmedDeletePanel(),
				}),
			);
		const panelTab = shown
			? [
					PanelText(h, {
						key: `panel-text-${shown.panel.id}`,
						props: { comic, panelId: shown.panel.id },
					}),
					deletePanel(shown.number),
				]
			: h.p.class(styles.hint).children(m.pickPanelHint());

		const castTabView = CastTab(h, {
			key: 'cast',
			props: {
				comic,
				currentId: selection._tag === 'Character' ? selection.characterId : null,
			},
		});

		const inspector = InspectorTabs(h, {
			props: { value: inspectorTabOf(model.tab), tabs: TABS.map(({ value }) => ({ value })) },
			onEmit: { Selected: ({ value }) => WorkspaceMessage.PickedTab({ tab: value }) },
			view: (parts) =>
				parts.root(h.section.class(styles.inspector).attr('aria-label', m.inspector())).children(
					parts
						.list(h.div.class(styles.tabs, styles.inspectorTabs).attr('aria-label', m.inspector()))
						.children(
							TABS.map(({ value, label }) =>
								parts.tab({ element: h.button.class(styles.tab), value }).children(label()),
							),
						),
					parts
						.panel({ element: h.div.class(styles.tabPanel), value: 'panel' })
						?.children(panelTab),
					parts.panel({ element: h.div.class(styles.tabPanel), value: 'cast' })?.children(
						// A written comic's cast is the user's to add to; the AI casts the others (REQ-494-8).
						comic.written
							? AddCharacterForm(h, { key: 'add-character', props: { comicId: comic.id } })
							: h.p.class(styles.hint).children(m.aiCastsNote()),
						castTabView,
					),
				),
		});

		const viewTabs = ViewTabs(h, {
			props: { value: model.tab, tabs: VIEW_TABS.map(({ value }) => ({ value })) },
			onEmit: { Selected: ({ value }) => WorkspaceMessage.PickedTab({ tab: value }) },
			view: (parts) =>
				parts
					.root(h.div.class(styles.viewTabs))
					.children(
						parts
							.list(h.div.class(styles.tabs).attr('aria-label', m.workspaceTabs()))
							.children(
								VIEW_TABS.map(({ value, label }) =>
									parts.tab({ element: h.button.class(styles.tab), value }).children(label()),
								),
							),
					),
		});

		// A strip whose panel images couldn't all be made says which, with a link to each (REQ-583-4).
		const missing = panelsNeedingImage(comic);
		const needsImages =
			missing.length === 0
				? null
				: h.div.class(styles.needsImages).children(
						h.p.children(h.span.attr('aria-hidden', 'true').children('⚠ '), m.stripNeedsImages()),
						h.ul.class(styles.needsImagesList).children(
							missing.map(({ panel, number }) =>
								h.li.key(panel.id).children(
									h.a
										.attr(
											'href',
											AppRoute.Panel.href({
												params: { comicId: comic.id, panelId: panel.id },
											}),
										)
										.children(m.panelNumber({ number })),
								),
							),
						),
					);

		return h.div
			.class(styles.root)
			.children(
				topBar,
				needsImages,
				viewTabs,
				h.div
					.class(styles.regions)
					.attr('data-view', model.tab)
					.children(storyboard, stage, inspector),
			);
	},
});

export const Workspace = WorkspaceNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			RenameComic.layer,
			SetImageFormat.layer,
			DeletePanel.layer,
			DownloadComic.layer,
			ExportComic.layer,
		),
	),
);
