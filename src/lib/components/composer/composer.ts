import { Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Collapsible, NumberField, RadioGroup } from 'effect/ui/kit';
import {
	CreateComic,
	CreateComicFailureReasonSchema,
	type CreateComicFailureReason,
} from '#lib/features/comics/client/create-comic.ts';
import { STORY_MAX_LENGTH } from '#lib/features/comics/contracts/create-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { AppRoute } from '#lib/routes.ts';
import {
	COMIC_INSTRUCTIONS_MAX_LENGTH,
	ImageFormatSchema,
	PresetStyleSchema,
	type ImageFormat,
	type PresetStyle,
} from '#lib/types/comic.ts';
import { ActivityCard, type Activity } from '../activity-card/activity-card';
import { PreferencesNoDeps } from '../preferences/preferences';
import {
	FieldErrorsSchema,
	NO_ERRORS,
	storyCountShown,
	toRequest,
	type SourceError,
} from './composer-input';
import styles from './composer.module.css';

const Navigation = Router.navigable(AppRoute);

const TEXT_FIELDS = ['source', 'instructions'] as const;
const FIELD_REFS = {
	source: Html.ref('Composer.source', 'textarea'),
	instructions: Html.ref('Composer.instructions', 'textarea'),
};

/** Each built-in style's name, one-line description and example picture, in their order. */
const STYLES: Record<PresetStyle, { name: () => string; description: () => string }> = {
	anime: { name: m.styleAnime, description: m.styleAnimeDescription },
	'classic-marvel': { name: m.styleClassicMarvel, description: m.styleClassicMarvelDescription },
	'franco-belgian': { name: m.styleFrancoBelgian, description: m.styleFrancoBelgianDescription },
	manga: { name: m.styleManga, description: m.styleMangaDescription },
	noir: { name: m.styleNoir, description: m.styleNoirDescription },
	'newspaper-strip': {
		name: m.styleNewspaperStrip,
		description: m.styleNewspaperStripDescription,
	},
	watercolour: { name: m.styleWatercolour, description: m.styleWatercolourDescription },
	webtoon: { name: m.styleWebtoon, description: m.styleWebtoonDescription },
	'pop-art': { name: m.stylePopArt, description: m.stylePopArtDescription },
	'ukiyo-e': { name: m.styleUkiyoE, description: m.styleUkiyoEDescription },
	'pencil-sketch': { name: m.stylePencilSketch, description: m.stylePencilSketchDescription },
	linocut: { name: m.styleLinocut, description: m.styleLinocutDescription },
	engraving: { name: m.styleEngraving, description: m.styleEngravingDescription },
	'pixel-art': { name: m.stylePixelArt, description: m.stylePixelArtDescription },
	'art-nouveau': { name: m.styleArtNouveau, description: m.styleArtNouveauDescription },
	risograph: { name: m.styleRisograph, description: m.styleRisographDescription },
	crayon: { name: m.styleCrayon, description: m.styleCrayonDescription },
	graffiti: { name: m.styleGraffiti, description: m.styleGraffitiDescription },
	'stained-glass': { name: m.styleStainedGlass, description: m.styleStainedGlassDescription },
};

const IMAGE_FORMATS: ReadonlyArray<{ value: ImageFormat; label: () => string }> = [
	{ value: 'both', label: m.imageFormatBoth },
	{ value: 'portrait', label: m.imageFormatPortrait },
	{ value: 'landscape', label: m.imageFormatLandscape },
];

/** What each failure says and what to do next (docs/rules/forms.md, "Loading and errors"). */
const FAILURES: Record<CreateComicFailureReason, { message: () => string; next: () => string }> = {
	notSetUp: { message: m.failedNotSetUp, next: m.failedNotSetUpNext },
	rateLimited: { message: m.errorRateLimited, next: m.failedRateLimitedNext },
	permission: { message: m.failedPermission, next: m.failedPermissionNext },
	provider: { message: m.failedProvider, next: m.failedProviderNext },
	invalidAnswer: { message: m.failedInvalidAnswer, next: m.failedInvalidAnswerNext },
	noImage: { message: m.failedNoImage, next: m.failedInvalidAnswerNext },
	invalidInput: { message: m.failedInvalidInput, next: m.failedInvalidInputNext },
	connection: { message: m.failedConnection, next: m.failedConnectionNext },
	storage: { message: m.failedStorage, next: m.failedStorageNext },
};

const SOURCE_ERRORS: Record<SourceError, () => string> = {
	missing: () => m.createComicSourceHint(),
	tooShort: () => m.createComicStoryTooShort({ min: 20 }),
	tooLong: () =>
		m.createComicStoryTooLong({ max: new Intl.NumberFormat(getLocale()).format(STORY_MAX_LENGTH) }),
};

const FailureSchema = Schema.Struct({
	reason: CreateComicFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

const ComposerModel = Schema.Struct({
	source: Schema.String,
	style: PresetStyleSchema,
	moreOpen: Schema.Boolean,
	panelCount: Schema.NullOr(Schema.Number),
	imageFormat: ImageFormatSchema,
	instructions: Schema.String,
	errors: FieldErrorsSchema,
	/** A request is running: the activity card stands in for the form. */
	running: Schema.Boolean,
	failure: Schema.NullOr(FailureSchema),
	/** How many requests have started: the card's key, so each starts its clock at 0:00. */
	runs: Schema.Number,
});
type ComposerModel = typeof ComposerModel.Type;

export const ComposerMessage = UiSchema.TaggedEnum({
	ChangedSource: { text: Schema.String },
	PickedStyle: { value: Schema.String },
	ToggledMoreOptions: { open: Schema.Boolean },
	UpdatedPanelCount: { value: Schema.NullOr(Schema.Number) },
	PickedImageFormat: { value: Schema.String },
	ChangedInstructions: { text: Schema.String },
	FocusedField: { field: Schema.Literals(TEXT_FIELDS) },
	Submitted: {},
	CancelledCreate: {},
	ClosedFailure: {},
	SucceededCreate: { comicId: Schema.String },
	FailedCreate: { reason: CreateComicFailureReasonSchema, details: Schema.NullOr(Schema.String) },
});

const SubmitButton = Html.ref('Composer.submit', 'button');
const focusSubmit = HtmlCommand.focus(SubmitButton, () => Component.noop);

/** A field's error, cleared once the user changes the field (REQ-201-3). */
const clearError = (model: ComposerModel, field: keyof typeof NO_ERRORS) => ({
	...model.errors,
	[field]: NO_ERRORS[field],
});

/**
 * The composer, Full comic mode (docs/v2/ux-proposal.md, "Creating a comic: one composer"):
 * a source, a style, and More options folded away. Make comic runs the request in the AI
 * activity card and opens the new comic.
 */
export const ComposerNoDeps = Html.component({
	name: 'Composer',
	props: Schema.Struct({ title: Schema.String }),
	model: ComposerModel,
	message: ComposerMessage,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({
		source: '',
		style: 'anime' as const,
		moreOpen: false,
		panelCount: null,
		imageFormat: 'portrait' as const,
		instructions: '',
		errors: NO_ERRORS,
		running: false,
		failure: null,
		runs: 0,
	}),
	update: {
		ChangedSource: ($, { text }) =>
			$.evolve({ source: text, errors: clearError($.model, 'source') }),
		PickedStyle: ($, { value }) => {
			const style = Schema.decodeUnknownOption(PresetStyleSchema)(value);
			return style._tag === 'Some' ? $.evolve({ style: style.value }) : $.model;
		},
		ToggledMoreOptions: ($, { open }) => $.evolve({ moreOpen: open }),
		// A browser scrolls only a text box's caret into view, which can leave the box under
		// the pinned "Create comic" bar; the whole box comes into view instead (REQ-485-1).
		FocusedField: ($, { field }) =>
			$.run(
				HtmlCommand.scrollIntoView(FIELD_REFS[field], () => Component.noop, { block: 'nearest' }),
			),
		UpdatedPanelCount: ($, { value }) =>
			$.evolve({ panelCount: value, errors: clearError($.model, 'panelCount') }),
		PickedImageFormat: ($, { value }) => {
			const format = Schema.decodeUnknownOption(ImageFormatSchema)(value);
			return format._tag === 'Some' ? $.evolve({ imageFormat: format.value }) : $.model;
		},
		ChangedInstructions: ($, { text }) =>
			$.evolve({ instructions: text, errors: clearError($.model, 'instructions') }),
		Submitted: ($) => {
			// One request at a time: a repeat while one runs starts nothing (REQ-032).
			if ($.model.running) {
				return $.model;
			}
			const request = toRequest($.model);
			if (request._tag === 'Invalid') {
				// Invalid input is marked next to its field, and nothing is sent (REQ-007).
				return $.evolve({
					errors: request.errors,
					failure: null,
					moreOpen: $.model.moreOpen || request.errors.panelCount || request.errors.instructions,
				});
			}
			return $.evolve({
				errors: NO_ERRORS,
				running: true,
				failure: null,
				runs: (runs) => runs + 1,
			}).run(
				CreateComic.make({ input: request.input }).pipe(
					Command.match({
						onSuccess: (comicId) => ComposerMessage.SucceededCreate({ comicId }),
						onFailure: ({ reason, details }) => ComposerMessage.FailedCreate({ reason, details }),
					}),
					// The library has the comic before its address opens, so it is found.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// The card goes, so focus goes back to the button that started it (forms.md).
		CancelledCreate: ($) =>
			$.evolve({ running: false }).run(Command.interrupt(CreateComic), focusSubmit),
		ClosedFailure: ($) => $.evolve({ failure: null }).run(focusSubmit),
		// The card stays until the workspace opens in its place.
		SucceededCreate: ($, { comicId }) =>
			$.run(Navigation.Comic.push({ params: { comicId } }).pipe(Command.asNoop)),
		FailedCreate: ($, { reason, details }) =>
			$.evolve({ running: false, failure: { reason, details } }),
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const card = (activity: Activity) =>
			ActivityCard(h, {
				key: `create-${model.runs}-${activity._tag}`,
				props: { activity },
				onEmit: {
					Cancelled: () => ComposerMessage.CancelledCreate(),
					TriedAgain: () => ComposerMessage.Submitted(),
					Closed: () => ComposerMessage.ClosedFailure(),
				},
			});

		if (model.running) {
			return h.div.class(styles.root).children(
				h.h1.class(styles.title).children(h.props.title),
				card({
					_tag: 'Running',
					description: m.creatingComicProgress(),
					announcement: m.creatingComicAnnouncement(),
					note: m.stayOnPage(),
					notify: true,
				}),
			);
		}

		const sourceError = model.errors.source === null ? null : SOURCE_ERRORS[model.errors.source]();
		const showCount = storyCountShown(model.source, STORY_MAX_LENGTH);
		const storyLength = model.source.trim().length;
		const number = new Intl.NumberFormat(getLocale());
		const instructionsLength = model.instructions.length;

		return h.div.class(styles.root).children(
			h.h1.class(styles.title).children(h.props.title),
			model.failure === null
				? null
				: card({
						_tag: 'Failed',
						title: m.generationFailedComicTitle(),
						message: FAILURES[model.failure.reason].message(),
						nextStep: FAILURES[model.failure.reason].next(),
						details: model.failure.details,
					}),
			h.form
				.class(styles.form)
				.attr('novalidate', '')
				.on('submit', ComposerMessage.Submitted())
				.children(
					// The source: a link, a story or both, in one field.
					h.div.class(styles.field).children(
						h.label.class(styles.label).attr('for', 'composer-source').children(m.source()),
						h.textarea
							.ref(FIELD_REFS.source)
							.on('focus', ComposerMessage.FocusedField({ field: 'source' }))
							.class(styles.textarea)
							.attrs({
								id: 'composer-source',
								rows: '6',
								placeholder: m.composerSourcePlaceholder(),
								'aria-describedby': [
									'composer-source-hint',
									showCount ? 'composer-source-count' : null,
									sourceError === null ? null : 'composer-source-error',
								]
									.filter((id) => id !== null)
									.join(' '),
								'aria-invalid': sourceError === null ? 'false' : 'true',
							})
							.value(model.source)
							.on('input', ({ value }) => ComposerMessage.ChangedSource({ text: value })),
						h.p
							.class(styles.hint)
							.attr('id', 'composer-source-hint')
							.children(m.composerSourceHint()),
						// Part of the description and no live region: it follows typing (REQ-307-1).
						showCount
							? h.p
									.class(storyLength > STORY_MAX_LENGTH ? styles.countOver : styles.hint)
									.attr('id', 'composer-source-count')
									.children(
										m.createComicStoryCount({
											count: number.format(storyLength),
											max: number.format(STORY_MAX_LENGTH),
										}),
									)
							: null,
						sourceError === null
							? null
							: h.p.class(styles.error).attr('id', 'composer-source-error').children(sourceError),
					),
					// The style: a grid of pictures, one stop for Tab, the arrows pick (REQ-306-1).
					h.section
						.class(styles.styles)
						.attr('aria-labelledby', 'composer-style-title')
						.children(
							h.h2
								.class(styles.sectionTitle)
								.attr('id', 'composer-style-title')
								.children(m.comicStyles()),
							RadioGroup(h, {
								key: 'style',
								props: {
									value: model.style,
									required: true,
									items: PresetStyleSchema.literals.map((value) => ({ value })),
								},
								onEmit: { Picked: ({ value }) => ComposerMessage.PickedStyle({ value }) },
								view: (group) =>
									group
										.root(
											h.div.class(styles.styleGrid).attrs({
												'aria-labelledby': 'composer-style-title',
												'aria-required': 'true',
											}),
										)
										.children(
											PresetStyleSchema.literals.map((value) =>
												group
													.radio({
														element: h.button
															.class(styles.styleCard)
															.key(value)
															// Named by the style alone; its description describes it (REQ-344-1).
															.attrs({
																'aria-labelledby': `style-${value}-name`,
																'aria-describedby': `style-${value}-description`,
															}),
														value,
													})
													.children(
														h.img.class(styles.stylePicture).attrs({
															src: `/styles/${value}.webp`,
															alt: '',
															loading: 'lazy',
															width: '400',
															height: '300',
														}),
														h.span.class(styles.styleName).children(
															group.indicator({
																element: h.span.class(styles.indicator),
																value,
																keepMounted: true,
															}),
															h.span
																.attr('id', `style-${value}-name`)
																.children(STYLES[value].name()),
														),
														h.span
															.class(styles.styleDescription)
															.attr('id', `style-${value}-description`)
															.children(STYLES[value].description()),
													),
											),
										),
							}),
						),
					// More options, closed by default (docs/v2/ux-proposal.md, "More options").
					Collapsible(h, {
						key: 'more-options',
						props: { open: model.moreOpen, keepMounted: false },
						onEmit: {
							Toggled: ({ open }) => ComposerMessage.ToggledMoreOptions({ open }),
							Settled: () => undefined,
						},
						view: (more) =>
							more.root(h.div.class(styles.more)).children(
								more
									.trigger(h.button.class(styles.moreTrigger).attr('type', 'button'))
									.children(
										h.span.class(styles.chevron).attr('aria-hidden', 'true'),
										m.moreOptions(),
									),
								more.panel(h.div.class(styles.morePanel))?.children(
									h.div.class(styles.field).children(
										h.span
											.class(styles.label)
											.attr('id', 'composer-panels-label')
											.children(m.createComicPanelCount()),
										NumberField(h, {
											key: 'panel-count',
											props: {
												value: model.panelCount,
												min: 1,
												max: 100,
												// Out of range or a fraction still reaches the contract, to say why (REQ-289-2).
												allowOutOfRange: true,
												step: 'any',
												locale: getLocale(),
											},
											onEmit: {
												Updated: ({ value }) => ComposerMessage.UpdatedPanelCount({ value }),
												Committed: ({ value }) => ComposerMessage.UpdatedPanelCount({ value }),
											},
											view: (field) =>
												field.root(h.div).children(
													field.input(
														h.input.class(styles.input).attrs({
															'aria-labelledby': 'composer-panels-label',
															'aria-describedby': model.errors.panelCount
																? 'composer-panels-hint composer-panels-error'
																: 'composer-panels-hint',
															'aria-invalid': model.errors.panelCount ? 'true' : 'false',
															placeholder: '',
														}),
													),
												),
										}),
										h.p
											.class(styles.hint)
											.attr('id', 'composer-panels-hint')
											.children(m.composerPanelCountHint()),
										model.errors.panelCount
											? h.p
													.class(styles.error)
													.attr('id', 'composer-panels-error')
													.children(m.createComicPanelCountError())
											: null,
									),
									h.div.class(styles.field).children(
										h.span
											.class(styles.label)
											.attr('id', 'composer-format-label')
											.children(m.imageFormat()),
										RadioGroup(h, {
											key: 'image-format',
											props: {
												value: model.imageFormat,
												items: IMAGE_FORMATS.map(({ value }) => ({ value })),
											},
											onEmit: {
												Picked: ({ value }) => ComposerMessage.PickedImageFormat({ value }),
											},
											view: (group) =>
												group
													.root(
														h.div
															.class(styles.choices)
															.attr('aria-labelledby', 'composer-format-label'),
													)
													.children(
														IMAGE_FORMATS.map(({ value, label }) =>
															group
																.radio({
																	element: h.button
																		.class(styles.choice)
																		.key(value)
																		.attrs(
																			value === 'both'
																				? { 'aria-describedby': 'composer-format-both' }
																				: {},
																		),
																	value,
																})
																.children(
																	group.indicator({
																		element: h.span.class(styles.indicator),
																		value,
																		keepMounted: true,
																	}),
																	label(),
																),
														),
													),
										}),
										h.p
											.class(styles.hint)
											.attr('id', 'composer-format-both')
											.children(m.imageFormatBothHint()),
									),
									h.div.class(styles.field).children(
										h.label
											.class(styles.label)
											.attr('for', 'composer-instructions')
											.children(m.comicInstructionsLabel()),
										h.textarea
											.ref(FIELD_REFS.instructions)
											.on('focus', ComposerMessage.FocusedField({ field: 'instructions' }))
											.class(styles.textarea)
											.attrs({
												id: 'composer-instructions',
												rows: '3',
												'aria-describedby': model.errors.instructions
													? 'composer-instructions-hint composer-instructions-count composer-instructions-error'
													: 'composer-instructions-hint composer-instructions-count',
												'aria-invalid': model.errors.instructions ? 'true' : 'false',
											})
											.value(model.instructions)
											.on('input', ({ value }) =>
												ComposerMessage.ChangedInstructions({ text: value }),
											),
										h.p
											.class(styles.hint)
											.attr('id', 'composer-instructions-hint')
											.children(
												h.span.class(styles.lock).attr('aria-hidden', 'true'),
												m.comicInstructionsHint(),
											),
										h.p
											.class(
												instructionsLength > COMIC_INSTRUCTIONS_MAX_LENGTH
													? styles.countOver
													: styles.hint,
											)
											.attr('id', 'composer-instructions-count')
											.children(
												m.createComicStoryCount({
													count: number.format(instructionsLength),
													max: number.format(COMIC_INSTRUCTIONS_MAX_LENGTH),
												}),
											),
										model.errors.instructions
											? h.p
													.class(styles.error)
													.attr('id', 'composer-instructions-error')
													.children(
														m.createComicInstructionsTooLong({
															max: COMIC_INSTRUCTIONS_MAX_LENGTH,
														}),
													)
											: null,
									),
								),
							),
					}),
					// Pinned to the bottom, so a phone sees it without scrolling past the styles (REQ-296-2).
					h.div
						.class(styles.submitBar)
						.children(
							h.button
								.class(styles.submit)
								.attr('type', 'submit')
								.ref(SubmitButton)
								.children(m.createComicSubmit()),
						),
				),
		);
	},
});

export const Composer = ComposerNoDeps.pipe(Component.provide(CreateComic.layer));
