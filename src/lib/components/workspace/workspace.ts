import { Layer, Schema } from 'effect';
import { Command, Component, Head, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Drawer, makeTabs } from 'effect/ui/kit';
import { RenameComic } from '#lib/features/comics/client/rename-comic.ts';
import { SetImageFormat } from '#lib/features/comics/client/set-image-format.ts';
import { ComicTitleSchema } from '#lib/features/comics/contracts/rename-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	type Comic,
	ComicSchema,
	type ImageFormat,
	ImageFormatSchema,
	type Panel,
} from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { ChoiceGroup } from '../settings/choice-group';
import { StoredImage } from '../stored-image/stored-image';
import { PanelImage } from './panel-image';
import {
	type ComicKind,
	type InspectorTab,
	InspectorTabSchema,
	kindOf,
	panelPlace,
	type Selection,
	SelectionSchema,
	selectionKey,
	shownVariant,
	tabFor,
} from './selection';
import { stageImage } from './stage-image';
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

const TitleField = Html.ref('Workspace.titleField', 'input');
const EditTitleButton = Html.ref('Workspace.editTitle', 'button');
const focusTitleField = HtmlCommand.focus(TitleField, () => Component.noop);
const focusEditTitle = HtmlCommand.focus(EditTitleButton, () => Component.noop);

export const WorkspaceMessage = UiSchema.TaggedEnum({
	StartedEditingTitle: {},
	ChangedTitle: { text: Schema.String },
	SubmittedTitle: {},
	CancelledTitle: {},
	RenamedComic: {},
	FailedRename: {},
	PickedTab: { tab: InspectorTabSchema },
	Drawing: { panelId: Schema.NullOr(Schema.String) },
	OpenedDetails: {},
	ClosedDetails: {},
	PickedImageFormat: { value: Schema.String },
	SavedImageFormat: {},
	FailedImageFormat: {},
});

/** What the image format's status line says after a pick. */
const FormatStatusSchema = Schema.Literals(['saved', 'notSaved']);

/** Why the title field is marked: nothing typed, or the write failed. */
const TitleErrorSchema = Schema.Literals(['empty', 'notSaved']);

const WorkspaceModel = Schema.Struct({
	editingTitle: Schema.Boolean,
	draftTitle: Schema.String,
	titleError: Schema.NullOr(TitleErrorSchema),
	/** The inspector tab picked here; a new selection opens its own (see `tabFor`). */
	tab: InspectorTabSchema,
	/** The panel whose image is being drawn, marked in the storyboard (REQ-301-4). */
	drawing: Schema.NullOr(Schema.String),
	/** The Comic details sheet is open (docs/v2/ux-proposal.md, "Comic details"). */
	details: Schema.Boolean,
	/** The format picked, shown at once while its write and the refetch run. */
	pickedFormat: Schema.NullOr(ImageFormatSchema),
	formatStatus: Schema.NullOr(FormatStatusSchema),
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

/** The comic's address for a selection, so each panel and character keeps its own (REQ-023). */
const hrefOf = (comicId: string, selection: Selection) => {
	switch (selection._tag) {
		case 'Cover':
			return AppRoute.Comic.href({ params: { comicId } });
		case 'Panel':
			return AppRoute.Panel.href({ params: { comicId, panelId: selection.panelId } });
		case 'Character':
			return AppRoute.Cast.href({ params: { comicId, characterId: selection.characterId } });
	}
};

/**
 * The comic's workspace (docs/v2/ux-proposal.md, "Comic workspace"): a top bar, the
 * storyboard, the stage and the inspector, all drawn from the one comic. The App keys it
 * by the comic, so moving between panels keeps the title being edited and the tab picked.
 */
export const WorkspaceNoDeps = Html.component({
	name: 'Workspace',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema, selection: SelectionSchema }),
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
		pickedFormat: null,
		formatStatus: null,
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
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const { comic, selection, title } = h.props;
		const link = (target: Selection, current: boolean, look: string = styles.slot) =>
			h.a
				.class(look)
				.attr('href', hrefOf(comic.id, target))
				.attrs(current ? { 'aria-current': 'page' } : {});

		const thumbnail = (image: Comic['cover'], label: string) => {
			const shown = shownVariant(image);
			return shown && image
				? StoredImage(h, {
						key: shown.src,
						props: { src: shown.src, alt: '', width: shown.width, height: shown.height },
					})
				: h.span.class(styles.emptyThumb).attr('aria-hidden', 'true').children(label);
		};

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

		// Comic details: a sheet with what can still change, now the image format (REQ-103-1).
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
			h.a
				.class(styles.action)
				.attr('href', AppRoute.Reader.href({ params: { comicId: comic.id } }))
				.children(m.read()),
		);

		// The storyboard: the cover, then every panel in reading order, the selected one marked.
		const storyboard = h.nav
			.class(styles.storyboard)
			.attr('aria-labelledby', 'workspace-storyboard')
			.children(
				h.h2.class(styles.heading).attr('id', 'workspace-storyboard').children(m.storyboard()),
				h.ol.class(styles.slots).children(
					h.li
						.key('cover')
						.children(
							link({ _tag: 'Cover' }, selection._tag === 'Cover').children(
								thumbnail(comic.cover, m.cover()),
								h.span.class(styles.slotLabel).children(m.cover()),
							),
						),
					comic.panels.map((panel, index) =>
						h.li
							.key(panel.id)
							.children(
								link(
									{ _tag: 'Panel', panelId: panel.id },
									selection._tag === 'Panel' && selection.panelId === panel.id,
								).children(
									thumbnail(panel.image, String(index + 1)),
									h.span.class(styles.slotLabel).children(m.panelNumber({ number: index + 1 })),
									h.span.class(styles.slotTitle).children(panel.editorialTitle),
									model.drawing === panel.id
										? h.span.class(styles.badge).children(m.drawingNow())
										: null,
								),
							),
					),
				),
				// The cast as a strip under the panels; each opens its character.
				h.h3.class(styles.subheading).attr('id', 'workspace-cast').children(m.inspectorCast()),
				h.ul
					.class(styles.cast)
					.attr('aria-labelledby', 'workspace-cast')
					.children(
						comic.characters.map((each) =>
							h.li
								.key(each.id)
								.children(
									link(
										{ _tag: 'Character', characterId: each.id },
										selection._tag === 'Character' && selection.characterId === each.id,
										styles.castLink,
									).children(each.name),
								),
						),
					),
			);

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
				.children(
					move(place.previous, m.previousPanel()),
					h.p.children(m.panelOfTotal({ number: place.number, total: place.total })),
					move(place.next, m.nextPanel()),
				);
		};

		const character =
			selection._tag === 'Character'
				? comic.characters.find(({ id }) => id === selection.characterId)
				: undefined;
		const panel =
			selection._tag === 'Panel'
				? comic.panels.find(({ id }) => id === selection.panelId)
				: undefined;

		const stage = h.section
			.class(styles.stage)
			.attr('aria-labelledby', 'workspace-stage')
			.children(
				h.h2
					.class(styles.heading)
					.attr('id', 'workspace-stage')
					.children(
						panel
							? m.panelNumber({ number: panelPlace(comic, panel.id)?.number ?? 0 })
							: (character?.name ?? m.cover()),
					),
				// Always here, in the same place, so a panel's image request runs on while the user
				// moves around the comic (REQ-301-4).
				PanelImage(h, {
					key: 'panel-image',
					props: { comic, panelId: panel?.id ?? null },
					onEmit: { Drawing: ({ panelId }) => WorkspaceMessage.Drawing({ panelId }) },
				}),
				panel ? panelStage(panel) : character ? null : stageImage(h, comic.cover, m.noCoverImage()),
			);

		const names = new Map(comic.characters.map(({ id, name }) => [id, name]));
		// Each speaker's head from this panel's current image, beside their lines (REQ-018). An
		// uploaded image has no crops, so the replaced image's heads don't show (REQ-584-4); a
		// panel saved before crops were listed matches them by panel.
		const headOf = (panel: Panel, characterId: string) => {
			const current = panel.imageCropIds;
			const crop = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find((image) =>
					current ? current.includes(image.id) : image.panelId === panel.id,
				);
			return crop
				? h.span.class(styles.head).children(
						StoredImage(h, {
							key: crop.head.src,
							// The name follows, so the picture adds nothing to read aloud.
							props: {
								src: crop.head.src,
								alt: '',
								width: crop.head.width,
								height: crop.head.height,
							},
						}),
					)
				: null;
		};
		const panelTab = panel
			? [
					h.h2.class(styles.heading).children(m.captions()),
					panel.captions.length === 0
						? h.p.class(styles.hint).children(m.noCaptions())
						: h.ul
								.class(styles.lines)
								.children(
									panel.captions.map((caption, index) => h.li.key(String(index)).children(caption)),
								),
					h.h2.class(styles.heading).children(m.dialogue()),
					panel.dialogue.length === 0
						? h.p.class(styles.hint).children(m.noDialogue())
						: h.ul.class(styles.lines).children(
								panel.dialogue.map((line, index) =>
									h.li
										.key(String(index))
										.class(styles.line)
										.children(
											headOf(panel, line.characterId),
											h.span.children(
												h.span.class(styles.speaker).children(names.get(line.characterId) ?? ''),
												' ',
												line.text,
											),
										),
								),
							),
				]
			: h.p.class(styles.hint).children(m.pickPanelHint());

		// The Cast tab gets its cards with #646; until then it shows the picked character's look.
		const castTab = character
			? h.p
					.class(character.look === undefined ? styles.hint : styles.look)
					.children(character.look ?? m.noLookYet())
			: h.p.class(styles.hint).children(m.pickCharacterHint());

		const inspector = InspectorTabs(h, {
			props: { value: model.tab, tabs: TABS.map(({ value }) => ({ value })) },
			onEmit: { Selected: ({ value }) => WorkspaceMessage.PickedTab({ tab: value }) },
			view: (parts) =>
				parts
					.root(h.section.class(styles.inspector).attr('aria-label', m.inspector()))
					.children(
						parts
							.list(h.div.class(styles.tabs).attr('aria-label', m.inspector()))
							.children(
								TABS.map(({ value, label }) =>
									parts.tab({ element: h.button.class(styles.tab), value }).children(label()),
								),
							),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'panel' })
							?.children(panelTab),
						parts
							.panel({ element: h.div.class(styles.tabPanel), value: 'cast' })
							?.children(castTab),
					),
		});

		return h.div
			.class(styles.root)
			.children(topBar, h.div.class(styles.regions).children(storyboard, stage, inspector));
	},
});

export const Workspace = WorkspaceNoDeps.pipe(
	Component.provide(Layer.mergeAll(RenameComic.layer, SetImageFormat.layer)),
);
