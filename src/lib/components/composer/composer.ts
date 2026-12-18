import { Layer, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { Collapsible, makeTabs, NumberField, RadioGroup } from 'effect/ui/kit';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { CreateWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
import { WrittenComicInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import {
	STORY_MAX_LENGTH,
	StoryKindSchema,
	type StoryKind,
} from '#lib/features/comics/contracts/create-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { AppRoute } from '#lib/routes.ts';
import {
	COMIC_INSTRUCTIONS_MAX_LENGTH,
	type Comic,
	ComicSchema,
	ImageFormatSchema,
	PresetStyleSchema,
	type ImageFormat,
} from '#lib/types/comic.ts';
import { ActivityCard, type Activity } from '../activity-card/activity-card';
import { FAILURES } from '../activity-card/failures';
import { FocusOnMount } from '../focus/focus-on-mount';
import { PreferencesNoDeps } from '../preferences/preferences';
import {
	ComposerModeSchema,
	type ComposerMode,
	FieldErrorsSchema,
	NO_ERRORS,
	storyCountShown,
	toRequest,
	type SourceError,
} from './composer-input';
import { STYLES } from '../comic-styles/comic-styles';
import { titleOf } from '../library/tiles';
import styles from './composer.module.css';

const Navigation = Router.navigable(AppRoute);

const TEXT_FIELDS = ['source', 'instructions'] as const;
const FIELD_REFS = {
	source: Html.ref('Composer.source', 'textarea'),
	instructions: Html.ref('Composer.instructions', 'textarea'),
};

const TitleField = Html.ref('Composer.title', 'input');

const IMAGE_FORMATS: ReadonlyArray<{ value: ImageFormat; label: () => string }> = [
	{ value: 'both', label: m.imageFormatBoth },
	{ value: 'portrait', label: m.imageFormatPortrait },
	{ value: 'landscape', label: m.imageFormatLandscape },
];

// The modes, a Kit Tabs list at the top: the source the user typed stays when it switches.
const ModeTabs = makeTabs({ value: ComposerModeSchema });
type ModeTab = { readonly value: ComposerMode; readonly label: () => string };
const MODES: ReadonlyArray<ModeTab> = [
	{ value: 'full', label: m.fullComic },
	{ value: 'strip', label: m.quickStrip },
	{ value: 'written', label: m.writeMyOwn },
];
/** From a comic, the composer makes its next episode, by the AI or by hand (REQ-499, REQ-581). */
const EPISODE_MODES: ReadonlyArray<ModeTab> = [
	{ value: 'episode', label: m.newEpisode },
	{ value: 'written', label: m.writeMyOwn },
];

const STORY_KINDS: ReadonlyArray<{ value: StoryKind; label: () => string }> = [
	{ value: 'continue', label: m.continueStory },
	{ value: 'new', label: m.newStory },
];

/**
 * A new episode starts in the earlier comic's style and image format (REQ-499-2). A custom
 * style has no card here yet (#660), so that comic's episode starts from the default.
 */
const startingLook = (earlier: Comic | null) => {
	const style = Schema.decodeUnknownOption(PresetStyleSchema)(earlier?.style);
	return {
		style: style._tag === 'Some' ? style.value : ('anime' as const),
		// A comic stored without a format has both variants (REQ-103-1).
		imageFormat: earlier ? (earlier.imageFormat ?? ('both' as const)) : ('portrait' as const),
	};
};

const SOURCE_ERRORS: Record<SourceError, () => string> = {
	missing: () => m.createComicSourceHint(),
	tooShort: () => m.createComicStoryTooShort({ min: 20 }),
	tooLong: () =>
		m.createComicStoryTooLong({ max: new Intl.NumberFormat(getLocale()).format(STORY_MAX_LENGTH) }),
};

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

const ComposerModel = Schema.Struct({
	mode: ComposerModeSchema,
	source: Schema.String,
	style: PresetStyleSchema,
	/** A quick strip's style: each mode keeps its own choice and default. */
	stripStyle: PresetStyleSchema,
	/** Write my own's title, and whether it was refused as empty (REQ-494-3). */
	title: Schema.String,
	titleMissing: Schema.Boolean,
	/** A written comic is being kept, or couldn't be (REQ-494-2). */
	writing: Schema.Boolean,
	writeFailed: Schema.Boolean,
	moreOpen: Schema.Boolean,
	panelCount: Schema.NullOr(Schema.Number),
	imageFormat: ImageFormatSchema,
	instructions: Schema.String,
	storyKind: StoryKindSchema,
	errors: FieldErrorsSchema,
	/** A request is running: the activity card stands in for the form. */
	running: Schema.Boolean,
	failure: Schema.NullOr(FailureSchema),
	/** How many requests have started: the card's key, so each starts its clock at 0:00. */
	runs: Schema.Number,
});
type ComposerModel = typeof ComposerModel.Type;

export const ComposerMessage = UiSchema.TaggedEnum({
	PickedMode: { mode: ComposerModeSchema },
	ChangedSource: { text: Schema.String },
	ChangedTitle: { text: Schema.String },
	FailedWrite: {},
	PickedStyle: { value: Schema.String },
	ToggledMoreOptions: { open: Schema.Boolean },
	UpdatedPanelCount: { value: Schema.NullOr(Schema.Number) },
	PickedImageFormat: { value: Schema.String },
	PickedStoryKind: { value: Schema.String },
	ChangedInstructions: { text: Schema.String },
	FocusedField: { field: Schema.Literals(TEXT_FIELDS) },
	Submitted: {},
	CancelledCreate: {},
	ClosedFailure: {},
	SucceededCreate: { comicId: Schema.String },
	FailedCreate: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
});

const SubmitButton = Html.ref('Composer.submit', 'button');
const focusSubmit = HtmlCommand.focus(SubmitButton, () => Component.noop);

/** The earlier comic a request names, when this is its next episode. */
const episodeArgs = ({ episodeOf }: { readonly episodeOf: Comic | null }) =>
	episodeOf === null ? {} : { episodeOf: episodeOf.id };

/** A field's error, cleared once the user changes the field (REQ-201-3). */
const clearError = (model: ComposerModel, field: keyof typeof NO_ERRORS) => ({
	...model.errors,
	[field]: NO_ERRORS[field],
});

/**
 * The composer (docs/v2/ux-proposal.md, "Creating a comic: one composer"). Full comic asks for
 * a source, a style, and More options folded away; Quick strip only for a source and a style
 * (REQ-583-1). Create comic runs the request in the AI activity card and opens the new comic.
 */
export const ComposerNoDeps = Html.component({
	name: 'Composer',
	props: Schema.Struct({
		title: Schema.String,
		focusSource: Schema.Boolean,
		/** The mode it opens in: `/new?mode=strip` opens Quick strip. */
		mode: ComposerModeSchema,
		/** The comic whose next episode this is, with its characters (REQ-499). */
		episodeOf: Schema.NullOr(ComicSchema),
	}),
	model: ComposerModel,
	message: ComposerMessage,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: ($) => ({
		mode: $.props.mode,
		source: '',
		...startingLook($.props.episodeOf),
		stripStyle: 'newspaper-strip' as const,
		title: '',
		titleMissing: false,
		writing: false,
		writeFailed: false,
		moreOpen: false,
		panelCount: null,
		instructions: '',
		// Continue is chosen first: most next episodes follow on (REQ-499-4).
		storyKind: 'continue' as const,
		errors: NO_ERRORS,
		running: false,
		failure: null,
		runs: 0,
	}),
	update: {
		PickedMode: ($, { mode }) => $.evolve({ mode }),
		ChangedTitle: ($, { text }) => $.evolve({ title: text, titleMissing: false }),
		FailedWrite: ($) => $.evolve({ writing: false, writeFailed: true }),
		ChangedSource: ($, { text }) =>
			$.evolve({ source: text, errors: clearError($.model, 'source') }),
		PickedStyle: ($, { value }) => {
			const style = Schema.decodeUnknownOption(PresetStyleSchema)(value);
			if (style._tag === 'None') {
				return $.model;
			}
			return $.model.mode === 'strip'
				? $.evolve({ stripStyle: style.value })
				: $.evolve({ style: style.value });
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
		PickedStoryKind: ($, { value }) => {
			const kind = Schema.decodeUnknownOption(StoryKindSchema)(value);
			return kind._tag === 'Some'
				? $.evolve({ storyKind: kind.value, errors: clearError($.model, 'source') })
				: $.model;
		},
		ChangedInstructions: ($, { text }) =>
			$.evolve({ instructions: text, errors: clearError($.model, 'instructions') }),
		Submitted: ($) => {
			// One request at a time: a repeat while one runs starts nothing (REQ-032).
			if ($.model.running || $.model.writing) {
				return $.model;
			}
			// A written comic needs no AI and no key: it is made here, empty (REQ-494-2).
			if ($.model.mode === 'written') {
				const input = Schema.decodeUnknownOption(WrittenComicInputSchema)({
					title: $.model.title,
					style: $.model.style,
					imageFormat: $.model.imageFormat,
				});
				return input._tag === 'None'
					? $.evolve({ titleMissing: true, writeFailed: false }).run(
							HtmlCommand.focus(TitleField, () => Component.noop),
						)
					: $.evolve({ writing: true, writeFailed: false }).run(
							CreateWrittenComic.make({ input: input.value, ...episodeArgs($.props) }).pipe(
								Command.match({
									onSuccess: (comicId) => ComposerMessage.SucceededCreate({ comicId }),
									onFailure: () => ComposerMessage.FailedWrite(),
								}),
								// The library has the comic before its address opens, so it is found.
								Command.afterRefetch('10 seconds'),
							),
						);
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
				CreateComic.make({ input: request.input, ...episodeArgs($.props) }).pipe(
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

		const { episodeOf } = h.props;
		const modes = episodeOf === null ? MODES : EPISODE_MODES;
		const sourceError = model.errors.source === null ? null : SOURCE_ERRORS[model.errors.source]();
		const showCount = storyCountShown(model.source, STORY_MAX_LENGTH);
		const storyLength = model.source.trim().length;
		const number = new Intl.NumberFormat(getLocale());
		const instructionsLength = model.instructions.length;

		// A new episode continues the earlier story, or tells a new one (REQ-499-4, REQ-499-5).
		const storyKindField = h.div.class(styles.field).children(
			h.span.class(styles.label).attr('id', 'composer-story-label').children(m.storyKind()),
			RadioGroup(h, {
				key: 'story-kind',
				props: { value: model.storyKind, items: STORY_KINDS.map(({ value }) => ({ value })) },
				onEmit: { Picked: ({ value }) => ComposerMessage.PickedStoryKind({ value }) },
				view: (group) =>
					group
						.root(h.div.class(styles.choices).attr('aria-labelledby', 'composer-story-label'))
						.children(
							STORY_KINDS.map(({ value, label }) =>
								group.radio({ element: h.button.class(styles.choice).key(value), value }).children(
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
		);

		// The image format: inside More options for a full comic, and on its own for a written one.
		const formatField = h.div.class(styles.field).children(
			h.span.class(styles.label).attr('id', 'composer-format-label').children(m.imageFormat()),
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
						.root(h.div.class(styles.choices).attr('aria-labelledby', 'composer-format-label'))
						.children(
							IMAGE_FORMATS.map(({ value, label }) =>
								group
									.radio({
										element: h.button
											.class(styles.choice)
											.key(value)
											.attrs(
												value === 'both' ? { 'aria-describedby': 'composer-format-both' } : {},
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
			h.p.class(styles.hint).attr('id', 'composer-format-both').children(m.imageFormatBothHint()),
		);

		// The source: a link, a story or both, in one field.
		const sourceField = h.div.class(styles.field).children(
			h.label.class(styles.label).attr('for', 'composer-source').children(m.source()),
			(h.props.focusSource
				? h.textarea.ref(FIELD_REFS.source).onMount(FocusOnMount())
				: h.textarea.ref(FIELD_REFS.source)
			)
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
			h.p.class(styles.hint).attr('id', 'composer-source-hint').children(m.composerSourceHint()),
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
		);

		const titleField = h.div.class(styles.field).children(
			h.label.class(styles.label).attr('for', 'composer-title').children(m.titleLabel()),
			h.input
				.class(styles.input)
				.ref(TitleField)
				.attrs({
					id: 'composer-title',
					type: 'text',
					...(model.titleMissing
						? { 'aria-invalid': 'true', 'aria-describedby': 'composer-title-error' }
						: {}),
				})
				.value(model.title)
				.on('input', ({ value }) => ComposerMessage.ChangedTitle({ text: value })),
			model.titleMissing
				? h.p.class(styles.error).attr('id', 'composer-title-error').children(m.titleMissing())
				: null,
		);

		const form = h.form
			.class(styles.form)
			.attr('novalidate', '')
			.on('submit', ComposerMessage.Submitted())
			.children(
				model.mode === 'strip' ? h.p.class(styles.hint).children(m.quickStripHint()) : null,
				model.mode === 'written' ? h.p.class(styles.hint).children(m.writeMyOwnHint()) : null,
				model.mode === 'episode' ? storyKindField : null,
				// A written comic starts from its title (REQ-494-1); a continued episode from the
				// earlier panels (REQ-499-4); the others from a source.
				model.mode === 'written'
					? titleField
					: model.mode === 'episode' && model.storyKind === 'continue'
						? null
						: sourceField,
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
								value: model.mode === 'strip' ? model.stripStyle : model.style,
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
														h.span.attr('id', `style-${value}-name`).children(STYLES[value].name()),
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
				// More options, closed by default (docs/v2/ux-proposal.md, "More options"). A quick
				// strip has none: no title, instructions, panel count or image format (REQ-583-1).
				model.mode === 'strip'
					? null
					: model.mode === 'written'
						? formatField
						: Collapsible(h, {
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
											formatField,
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
			);

		return h.div.class(styles.root).children(
			h.h1.class(styles.title).children(h.props.title),
			model.writeFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.comicNotWritten())
				: null,
			model.failure === null
				? null
				: card({
						_tag: 'Failed',
						title: m.generationFailedComicTitle(),
						message: FAILURES[model.failure.reason].message(),
						nextStep: FAILURES[model.failure.reason].next(),
						details: model.failure.details,
					}),
			// The earlier comic, whose characters the new one keeps (REQ-499-1).
			episodeOf === null
				? null
				: h.p
						.class(styles.from)
						.children(
							h.span.class(styles.fromLabel).children(m.charactersFrom()),
							' ',
							h.strong.children(titleOf(episodeOf)),
						),
			ModeTabs(h, {
				key: 'mode',
				props: { value: model.mode, tabs: modes.map(({ value }) => ({ value })) },
				onEmit: { Selected: ({ value }) => ComposerMessage.PickedMode({ mode: value }) },
				view: (parts) =>
					parts
						.root(h.div.class(styles.modes))
						.children(
							parts
								.list(h.div.class(styles.modeList).attr('aria-label', m.composerMode()))
								.children(
									modes.map(({ value, label }) =>
										parts.tab({ element: h.button.class(styles.mode), value }).children(label()),
									),
								),
							parts.panel({ element: h.div, value: model.mode })?.children(form),
						),
			}),
		);
	},
});

export const Composer = ComposerNoDeps.pipe(
	Component.provide(Layer.mergeAll(CreateComic.layer, CreateWrittenComic.layer)),
);
