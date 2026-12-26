// Cover and settings (#806).
import type { Html } from 'effect/ui/html';
import { Drawer } from 'effect/ui/kit';
import { BoxLooksForm } from '../../comic-details/box-looks-form';
import { ComicFacts } from '../../comic-details/comic-facts';
import { WriterForm } from '../../comic-details/writer-form';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, type ComicMode, modeOf } from '#lib/types/comic.ts';
import { ChoiceGroup } from '../../settings/choice-group';
import { briefLabel, DRAW_BUTTON_ID } from '../selection';
import { panelsNeedingLandscape } from '../needs-image';
import textStyles from '../text.module.css';
import coverStyles from './cover-settings.module.css';
import sheetsStyles from './sheets.module.css';
import { aiLabel, usesAi } from '../../ai-mark/ai-mark';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { type FormatStatusSchema, WorkspaceDef, type WorkspaceModel } from './model';
import { WorkspaceMessage } from './messages';
import type { Frame } from './frame';

/** The two modes, as the composer offers them, each with a line on what it means (#898). */
const COMIC_MODES: ReadonlyArray<{ value: ComicMode; label: () => string; hint: () => string }> = [
	{ value: 'portrait', label: m.comicModePanels, hint: m.comicModePanelsHint },
	{ value: 'both', label: m.comicModePages, hint: m.comicModePagesHint },
];

/** The image format's status line, always here so a screen reader hears each change. */
const formatStatus = <M>(h: Html.H<M>, status: typeof FormatStatusSchema.Type | null) => {
	const line = h.p.attr('role', 'status');
	switch (status) {
		case 'saved':
			return line.class(textStyles.hint).children(m.imageFormatSaved());
		case 'notSaved':
			return line.class(textStyles.error).children(m.imageFormatNotSaved());
		case null:
			return line;
	}
};

/** What should change, and Redraw, first in a phone's sheet of a panel or the cover. */
export const draftRow = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, image: Comic['cover']) => {
		// A phone's panel or cover sheet starts with what should change (or anything to add, before
		// the first image, #983) and Redraw, which opens the
		// Redraw box with it, and gets focus back from it (#802, #810).
		const row = h.form
			.class(coverStyles.draftRow)
			.attr('novalidate', '')
			.on('submit', WorkspaceMessage.PressedRedraw())
			.children(
				h.input
					.class(kit.field)
					.attrs({
						type: 'text',
						'aria-label': briefLabel(image),
						placeholder: briefLabel(image),
					})
					.value(model.draft)
					.on('input', ({ value }) => WorkspaceMessage.ChangedDraft({ text: value })),
				h.button
					.class(kit.primary)
					.attrs({
						type: 'submit',
						id: DRAW_BUTTON_ID,
						'aria-haspopup': 'dialog',
						...usesAi(),
					})
					.children(aiLabel(h, image === undefined ? m.draw() : m.redraw())),
			);
		return row;
	},
);

/** Cover and settings (#806), in the right panel or a sheet. */
/** What the title's field says is wrong, if anything. */
const titleErrorText = (error: typeof WorkspaceModel.Type.titleError) => {
	if (error === null) {
		return null;
	}
	return error === 'empty' ? m.titleRequired() : m.titleNotSaved();
};

export const coverSettings = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame) => {
		const { comic, phone } = at;
		const titleError = titleErrorText(model.titleError);
		// The title, renamed in Cover and settings (#806): Enter or leaving the field saves it.
		const titleField = h.form
			.class(coverStyles.titleForm)
			.attr('novalidate', '')
			.on('submit', WorkspaceMessage.SubmittedTitle())
			.children(
				h.label.class(textStyles.label).attr('for', 'workspace-title').children(m.titleLabel()),
				h.input
					.class(coverStyles.titleInput)
					.attrs({
						id: 'workspace-title',
						type: 'text',
						autocomplete: 'off',
						'aria-invalid': titleError === null ? 'false' : 'true',
						...(titleError !== null && { 'aria-describedby': 'workspace-title-error' }),
					})
					.value(model.draftTitle ?? comic.title)
					.on('input', ({ value }) => WorkspaceMessage.ChangedTitle({ text: value }))
					.on('change', () => WorkspaceMessage.SubmittedTitle())
					// Escape abandons the change (REQ-398-3).
					.on('keydown', ({ key }) =>
						key === 'Escape' ? WorkspaceMessage.CancelledTitle() : undefined,
					),
				titleError === null
					? null
					: h.p
							.class(textStyles.error)
							.attrs({ id: 'workspace-title-error', role: 'alert' })
							.children(titleError),
			);

		// Cover and settings (#806): the title, the image format (REQ-103-1) and the looks of its
		// boxes (REQ-498), each applied at once, then what was fixed when the comic was made.
		// A phone's sheets wait for the breakpoint, so none opens on a wide screen (#810).
		// Panels with a portrait and no landscape, after a switch to Pages (#898): how many, and a
		// way to draw them all. Nothing draws by itself, since each landscape costs a drawing.
		const needLandscape = panelsNeedingLandscape(comic).length;
		const landscapes =
			needLandscape === 0
				? null
				: h.div.class(coverStyles.landscapes).children(
						h.p.class(textStyles.hint).children(m.landscapesNeeded({ count: needLandscape })),
						at.ai &&
							h.button
								.class(kit.button)
								.attrs({
									type: 'button',
									...usesAi(),
									...(h.props.drawing !== null && { 'aria-disabled': 'true' }),
								})
								.on('click', WorkspaceMessage.PressedDrawLandscapes())
								.children(aiLabel(h, m.drawAllLandscapes())),
					);
		const settings = [
			// On a phone the cover's sheet starts with its drawing, as a panel's does.
			phone && at.ai && comic.layout !== 'strip' ? draftRow(h, model, comic.cover) : null,
			titleField,
			WriterForm(h, {
				key: 'writer',
				props: { comicId: comic.id, writer: comic.writer ?? '' },
			}),
			ChoiceGroup(h, {
				id: 'image-format',
				title: m.comicMode(),
				value: modeOf(model.pickedFormat ?? comic.imageFormat),
				choices: COMIC_MODES.map(({ value, label, hint }) => ({
					value,
					label: label(),
					hint: hint(),
				})),
				onPick: (value) => WorkspaceMessage.PickedImageFormat({ value }),
			}),
			formatStatus(h, model.formatStatus),
			landscapes,
			BoxLooksForm(h, { key: `looks-${model.looksRestored}`, props: { comic } }),
			ComicFacts(h, { key: 'facts', props: { comic } }),
		];
		return settings;
	},
);

/** Cover and settings in a sheet; `trigger` draws the button that opens it. */
export const detailsSheet = WorkspaceDef.fragment(
	(h, model: typeof WorkspaceModel.Type, at: Frame, trigger: boolean) => {
		// Cover and settings in a sheet: a quick strip's, which has no cover to select, from a button
		// in its Pages list, and on a phone also the cover's, as it is chosen (#806, #810).
		const sheet = Drawer(h, {
			key: 'details',
			props: { open: model.details, swipeDirection: 'down' },
			onEmit: {
				RequestedOpen: () => WorkspaceMessage.OpenedDetails(),
				RequestedClose: () => WorkspaceMessage.ClosedDetails(),
				Snapped: () => undefined,
				Settled: () => undefined,
			},
			view: (drawer) =>
				h.div
					.class(sheetsStyles.detailsHost)
					.children(
						trigger
							? drawer.trigger(h.button.class(kit.button)).children(m.coverAndSettings())
							: null,
						drawer
							.portal(h.div)
							?.children(
								drawer.backdrop(h.div.class(surface.backdrop)),
								drawer
									.viewport(h.div.class(sheetsStyles.sheetViewport))
									.children(
										drawer
											.popup(h.div.class(sheetsStyles.sheet))
											.children(
												drawer.title(h.h2.class(textStyles.heading)).children(m.coverAndSettings()),
												drawer
													.content(h.div.class(sheetsStyles.sheetContent))
													.children(...coverSettings(h, model, at)),
												drawer.close(h.button.class(kit.button)).children(m.close()),
											),
									),
							),
					),
		});
		return sheet;
	},
);
