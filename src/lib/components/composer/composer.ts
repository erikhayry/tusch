import { Layer, Option, Schema } from 'effect';
import { Command, Component, Head, Router, UiSchema, View } from 'effect/ui';
import { Html, HtmlCommand, HtmlSubscription } from 'effect/ui/html';
import { AsyncResult } from 'effect/reactivity';
import { Dialog, makeTabs, Menu, NumberField, RadioGroup, Select } from 'effect/ui/kit';
import {
	AskStoryQuestions,
	OutlineStory,
} from '#lib/features/comics/client/ask-story-questions.ts';
import {
	OUTLINE_LINE_MAX_LENGTH,
	OutlinePanelsSchema,
	StoryOutlineResultSchema,
} from '#lib/features/comics/contracts/story-outline.ts';
import { CheckStory, StoryFixSchema } from '#lib/features/comics/client/check-story.ts';
import { CreateComic } from '#lib/features/comics/client/create-comic.ts';
import { RestoreText } from '#lib/features/comics/client/restore-text.ts';
import { TextStepSchema } from '#lib/features/comics/client/text-history.ts';
import {
	type CreateComicInput,
	CreateComicInputSchema,
} from '#lib/features/comics/contracts/create-comic.ts';
import {
	STORY_ANSWER_MAX_LENGTH,
	StoryQuestionsResultSchema,
} from '#lib/features/comics/contracts/story-questions.ts';
import { CreateWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
import { GenerateStyle } from '#lib/features/comics/client/generate-style.ts';
import {
	DeleteStyle,
	ListSavedStyles,
	SaveStyle,
} from '#lib/features/comics/client/saved-style-store.ts';
import {
	SaveStyleInputSchema,
	type SavedStyle,
} from '#lib/features/comics/contracts/saved-style.ts';
import { WrittenComicInputSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import {
	CustomStyleSchema,
	STORY_MAX_LENGTH,
	StoryKindSchema,
	type StoryKind,
} from '#lib/features/comics/contracts/create-comic.ts';
import { GetSettingsStatus } from '#lib/features/settings/client/settings-api.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import { AppRoute } from '#lib/routes.ts';
import {
	COMIC_INSTRUCTIONS_MAX_LENGTH,
	type Comic,
	ComicSchema,
	ComicStyleSchema,
	CUSTOM_STYLE_MAX_LENGTH,
	type ComicMode,
	ComicModeSchema,
	modeOf,
	PresetStyleSchema,
} from '#lib/types/comic.ts';
import { ActivityCard, type Activity } from '../activity-card/activity-card';
import { failureWords } from '../activity-card/failures';
import { KidsComposer } from '../kids-composer/kids-composer';
import { QuestionList } from '../questions/question-list';
import {
	addRow,
	canAddRow,
	changeRow,
	deleteRow,
	moveRow,
	type OutlineRow,
	OutlineRowSchema,
	outlineFrom,
	rowsOf,
} from './outline';
import { PreferencesNoDeps } from '../preferences/preferences';
import {
	ComposerModeSchema,
	newComicDialogId,
	type ComposerMode,
	type CustomStyleError,
	customStyleError,
	FieldErrorsSchema,
	NO_ERRORS,
	missingOf,
	storyCountShown,
	toRequest,
	type Missing,
	type SourceError,
} from './composer-input';
import { STYLES } from '../comic-styles/comic-styles';
import { confirmDialog } from '../confirm-dialog/confirm-dialog';
import { aiNeedsLine, aiSetupDialog, neededByAi, NeededByAiSchema } from '../settings/ai-setup';
import { StoredImage } from '../stored-image/stored-image';
import { waitingStrip } from '../waiting-strip/waiting-strip';
import { titleOf } from '../library/tiles';
import styles from './composer.module.css';
import submitStyles from './submit-bar.module.css';
import kit from '../kit/controls.module.css';

const Navigation = Router.navigable(AppRoute);

const TEXT_FIELDS = ['source', 'instructions'] as const;
const FIELD_REFS = {
	source: Html.ref('Composer.source', 'textarea'),
	instructions: Html.ref('Composer.instructions', 'textarea'),
};

const TitleField = Html.ref('Composer.title', 'input');
const CustomStyleField = Html.ref('Composer.customStyle', 'textarea');
const GenerateButton = Html.ref('Composer.generateStyle', 'button');
const StyleMenuButton = Html.ref('Composer.styleMenu', 'button');

/** The Custom card's value; a saved style's value is its id, a UUID (REQ-604-1). */
const CUSTOM = 'custom';

const CUSTOM_STYLE_ERRORS: Record<CustomStyleError, () => string> = {
	tooShort: () => m.customStyleTooShort(),
	tooLong: () => m.customStyleTooLong(),
	noWords: () => m.generateStyleNeedsWords(),
};

const STYLE_ACTIONS = [{ value: 'delete', label: () => m.deleteStyle() }] as const;

/** The two modes, each with a line on what it means (#895). */
const COMIC_MODES: ReadonlyArray<{ value: ComicMode; label: () => string; hint: () => string }> = [
	{ value: 'portrait', label: m.comicModePanels, hint: m.comicModePanelsHint },
	{ value: 'both', label: m.comicModePages, hint: m.comicModePagesHint },
];
const modeHintId = (mode: ComicMode) => `composer-format-${mode}`;

// The modes, a Kit Tabs list at the top: the source the user typed stays when it switches.
const ModeTabs = makeTabs({ value: ComposerModeSchema });
type ModeTab = {
	readonly value: ComposerMode;
	readonly label: () => string;
	readonly hint?: () => string;
};
/** The kinds, with the Library's card titles and hints (#787, #789). */
const MODES: ReadonlyArray<ModeTab> = [
	{ value: 'full', label: m.fullComic, hint: m.fullComicHint },
	{ value: 'strip', label: m.quickStrip, hint: m.quickStripCardHint },
	{ value: 'written', label: m.writeMyOwn, hint: m.writeMyOwnCardHint },
	{ value: 'kids', label: m.kidsComic, hint: m.kidsComicCardHint },
	{ value: 'episode', label: m.newEpisode, hint: m.newEpisodeCardHint },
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
 * A new episode starts in the earlier comic's style and mode (REQ-499-2), a custom one with
 * its description (REQ-499-3). A new comic starts as Panels (REQ-416-1).
 */
const startingLook = (earlier: Comic | null) => {
	const style = Schema.decodeUnknownOption(ComicStyleSchema)(earlier?.style);
	return {
		style: style._tag === 'Some' ? style.value : ('anime' as const),
		customStyle: earlier?.style === 'custom' ? (earlier.customStyle ?? '') : '',
		imageFormat: earlier ? modeOf(earlier.imageFormat) : ('portrait' as const),
	};
};

/** What "Create comic" says is missing before it is pressed (#789, #790). */
const MISSING: Record<Missing, () => string> = {
	source: () => m.missingSource(),
	title: () => m.missingTitle(),
	comic: () => m.pickEpisodeComic(),
	anyComic: () => m.episodeNeedsComic(),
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

/** One thing the story check found, and what became of it (#886). */
const StoryCheckItemSchema = Schema.Struct({
	id: Schema.Number,
	...StoryFixSchema.fields,
	state: Schema.Literals(['open', 'fixing', 'fixed']),
});
type StoryCheckItem = typeof StoryCheckItemSchema.Type;

/** What the composer tells the App. */
export const ComposerEvents = UiSchema.TaggedEnum({
	/** The comic opens with these fixes of its story made, for the editor's Undo (#886). */
	FixedStory: { comicId: Schema.String, steps: Schema.Array(TextStepSchema) },
});

const ComposerModel = Schema.Struct({
	/** From 48em, where the first field is in view as it opens (#1006); null until it is known. */
	wide: Schema.NullOr(Schema.Boolean),
	mode: ComposerModeSchema,
	source: Schema.String,
	style: ComicStyleSchema,
	/** The saved style chosen, by id; the style is then `custom`, with its description (REQ-604-3). */
	savedStyle: Schema.NullOr(Schema.String),
	/** The Custom card's description: typed, or generated and then maybe edited (REQ-97, REQ-602). */
	customStyle: Schema.String,
	/** A style is being generated, in the activity card (REQ-602-1). */
	generating: Schema.Boolean,
	/** How many generations have started: their card's key, so each clock starts at 0:00. */
	styleRuns: Schema.Number,
	/** The last generated style's name and picture, for Save style (REQ-604-2). */
	generated: Schema.NullOr(
		Schema.Struct({ name: Schema.String, picture: Schema.NullOr(Schema.String) }),
	),
	/** The description was made but its picture wasn't (REQ-602-6). */
	pictureFailed: Schema.Boolean,
	styleFailure: Schema.NullOr(
		Schema.Struct({ reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) }),
	),
	savingStyle: Schema.Boolean,
	/** A saved style's storage failed: saving or deleting it (REQ-604). */
	styleStorageFailed: Schema.Boolean,
	styleMenuFor: Schema.NullOr(Schema.String),
	confirmingStyle: Schema.NullOr(Schema.String),
	/** New episode's comic picker is open (#791). */
	episodePickerOpen: Schema.Boolean,
	deletingStyle: Schema.Boolean,
	/**
	 * Where focus goes once the delete dialog has closed: back to a saved card's menu button
	 * (by its style id), or to the chosen card once the style is gone.
	 */
	refocus: Schema.NullOr(
		Schema.Union([Schema.Struct({ menu: Schema.String }), Schema.Literal('card')]),
	),
	/** A quick strip's style: each mode keeps its own choice and default. */
	stripStyle: PresetStyleSchema,
	/** Write my own's title, and whether it was refused as empty (REQ-494-3). */
	title: Schema.String,
	titleMissing: Schema.Boolean,
	/** The dialog open for a missing key or models (#1001). */
	settingUpAi: Schema.NullOr(NeededByAiSchema),
	/** A written comic is being kept, or couldn't be (REQ-494-2). */
	writing: Schema.Boolean,
	writeFailed: Schema.Boolean,
	panelCount: Schema.NullOr(Schema.Number),
	/** The mode, by the format it stores: Panels or Pages (#895). */
	imageFormat: ComicModeSchema,
	instructions: Schema.String,
	storyKind: StoryKindSchema,
	errors: FieldErrorsSchema,
	/** A request is running: the activity card stands in for the form. */
	running: Schema.Boolean,
	failure: Schema.NullOr(FailureSchema),
	/** How many requests have started: the card's key, so each starts its clock at 0:00. */
	runs: Schema.Number,
	/** The request the AI is asked about before the comic is written from it (#884). */
	pending: Schema.NullOr(CreateComicInputSchema),
	/** What it found and asks, with the answer picked per question; shown in the form's place. */
	story: Schema.NullOr(
		Schema.Struct({
			...StoryQuestionsResultSchema.fields,
			picks: Schema.Array(Schema.Number),
		}),
	),
	/** The AI writes the outline: the card says so (#885). */
	outlining: Schema.Boolean,
	/** The outline as the user changes it; kept while they go back to the questions. */
	outline: Schema.NullOr(Schema.Array(OutlineRowSchema)),
	/** The outline is what shows, in the form's place. */
	onOutline: Schema.Boolean,
	/** "Write the panels" was pressed with no line on any page. */
	outlineEmpty: Schema.Boolean,
	/** The comic that was written, while its story is checked and the check shows (#886). */
	made: Schema.NullOr(Schema.String),
	/** What the check found, in the form's place; a fixed one stays, an ignored one goes. */
	check: Schema.NullOr(Schema.Array(StoryCheckItemSchema)),
	/** A fix couldn't be saved. */
	fixFailed: Schema.Boolean,
});
type ComposerModel = typeof ComposerModel.Type;

export const ComposerMessage = UiSchema.TaggedEnum({
	PickedMode: { mode: ComposerModeSchema },
	ChangedSource: { text: Schema.String },
	ChangedTitle: { text: Schema.String },
	FailedWrite: {},
	PickedStyle: { value: Schema.String },
	ChangedCustomStyle: { text: Schema.String },
	RequestedStyle: {},
	CancelledStyle: {},
	ClosedStyleFailure: {},
	SucceededStyle: {
		name: Schema.String,
		description: Schema.String,
		picture: Schema.NullOr(Schema.String),
	},
	FailedStyle: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	RequestedSaveStyle: {},
	SavedStyle: { id: Schema.String },
	OpenedStyleMenu: { id: Schema.String },
	ClosedStyleMenu: {},
	PickedStyleAction: { id: Schema.String, action: Schema.String },
	CancelledStyleDelete: {},
	SettledStyleDialog: {},
	ConfirmedStyleDelete: {},
	DeletedStyle: {},
	FailedStyleStorage: {},
	UpdatedPanelCount: { value: Schema.NullOr(Schema.Number) },
	PickedImageFormat: { value: Schema.String },
	PickedStoryKind: { value: Schema.String },
	ChangedInstructions: { text: Schema.String },
	FocusedField: { field: Schema.Literals(TEXT_FIELDS) },
	Submitted: {},
	CancelledCreate: {},
	ClosedFailure: {},
	OpenedEpisodePicker: {},
	ClosedEpisodePicker: {},
	PickedEpisodeComic: { id: Schema.String },
	/** Close or Escape: back to the library underneath (#789). */
	Closed: {},
	OpenedAiSetup: { step: NeededByAiSchema },
	SavedAiKey: { modelsSaved: Schema.Boolean },
	ClosedAiSetup: { step: NeededByAiSchema },
	ChangedWide: { wide: Schema.Boolean },
	/** `check`: the AI wrote it, so its story is checked before it opens (#886). */
	SucceededCreate: { comicId: Schema.String, check: Schema.Boolean },
	GotStoryCheck: { checks: Schema.Array(StoryFixSchema) },
	PressedStoryFix: { id: Schema.Number },
	AppliedStoryFix: { id: Schema.Number },
	FailedStoryFix: { id: Schema.Number },
	IgnoredStory: { id: Schema.Number },
	OpenedComic: {},
	FailedCreate: { reason: GenerationFailureReasonSchema, details: Schema.NullOr(Schema.String) },
	GotStoryQuestions: StoryQuestionsResultSchema.fields,
	PickedStoryAnswer: { question: Schema.Number, answer: Schema.Number },
	/** Write the comic with the picked answers, or with the recommended ones. */
	AnsweredStory: { skipped: Schema.Boolean },
	GotOutline: StoryOutlineResultSchema.fields,
	ChangedOutlineLine: { id: Schema.Number, text: Schema.String },
	PickedOutlinePanels: { id: Schema.Number, value: Schema.String },
	MovedOutlinePage: { id: Schema.Number, by: Schema.Literals([-1, 1]) },
	DeletedOutlinePage: { id: Schema.Number },
	AddedOutlinePage: {},
	/** Back, to the questions that were asked. */
	LeftOutline: {},
	WroteOutline: {},
});

/** A card's picture: a bundled example, or a stored or generated one, or none yet. */
type CardPicture =
	{ readonly bundled: string } | { readonly key: string; readonly src: string | null };

/** The style RadioGroup's parts, as its view is given them. */
type StyleGroup = Parameters<NonNullable<Parameters<typeof RadioGroup>[1]['view']>>[0];

const SubmitButton = Html.ref('Composer.submit', 'button');
const StyleCard = Html.ref('Composer.styleCard', 'button');

/** The saved styles once read; none while they load or when they can't be read. */
const savedStylesOf = (result: AsyncResult.AsyncResult<ReadonlyArray<SavedStyle>, unknown>) =>
	AsyncResult.isSuccess(result) ? result.value : [];

/**
 * The style a request is made in: a saved style is sent as Custom with its description, so
 * deleting it later changes no comic (REQ-604-3, REQ-604-4).
 */
const lookOf = (model: ComposerModel, saved: ReadonlyArray<SavedStyle>) => {
	const chosen = saved.find(({ id }) => id === model.savedStyle);
	return chosen
		? { style: 'custom' as const, customStyle: chosen.description }
		: { style: model.style, customStyle: model.customStyle };
};

/** The chosen card: a saved style's id, or the style itself. */
const chosenCard = (model: ComposerModel) =>
	model.mode === 'strip' ? model.stripStyle : (model.savedStyle ?? model.style);

const focusCard = (value: string) => HtmlCommand.focus(StyleCard.at(value), () => Component.noop);
const focusSubmit = HtmlCommand.focus(SubmitButton, () => Component.noop);
const FirstStoryAnswer = Html.ref('Composer.firstStoryAnswer', 'button');

/** Opens the comic that was made. */
const goTo = (comicId: string) =>
	Navigation.Comic.push({ params: { comicId } }).pipe(Command.asNoop);

const fixing = ({ state }: StoryCheckItem) => state === 'fixing';

const withState = (
	items: ReadonlyArray<StoryCheckItem>,
	id: number,
	state: StoryCheckItem['state'],
) => items.map((item) => (item.id === id ? { ...item, state } : item));

/** The request that writes and draws the comic, and what its end tells the composer. */
const createComic = (input: CreateComicInput, props: { readonly episodeOf: Comic | null }) =>
	CreateComic.make({ input, ...episodeArgs(props) }).pipe(
		Command.match({
			// A quick strip stays one step.
			onSuccess: (comicId) =>
				ComposerMessage.SucceededCreate({ comicId, check: input.layout !== 'strip' }),
			onFailure: ({ reason, details }) => ComposerMessage.FailedCreate({ reason, details }),
		}),
		// The library has the comic before its address opens, so it is found.
		Command.afterRefetch('10 seconds'),
	);

/**
 * Whether the AI is asked about the story first (#884): a comic from a link, never a quick
 * strip, which stays one step. A typed story is the user's own reading already.
 */
const asksAboutStory = (input: CreateComicInput) =>
	input.url !== undefined && input.layout !== 'strip';

const cut = (text: string) => text.slice(0, STORY_ANSWER_MAX_LENGTH);

const FirstOutlineLine = Html.ref('Composer.firstOutlineLine', 'input');
const LastOutlineLine = Html.ref('Composer.lastOutlineLine', 'input');
const AddOutlinePage = Html.ref('Composer.addOutlinePage', 'button');
const focusOutline = HtmlCommand.focus(FirstOutlineLine, () => Component.noop);

/** The outline the AI proposes for the comic this request makes (#885). */
const askOutline = (input: CreateComicInput, props: { readonly episodeOf: Comic | null }) =>
	OutlineStory.make({ input, ...episodeArgs(props) }).pipe(
		Command.map((outline) => ComposerMessage.GotOutline(outline)),
	);

const StoryFixButton = Html.ref('Composer.storyFix', 'button');
const OpenComicButton = Html.ref('Composer.openComic', 'button');

/** Focus for the check once an item is dealt with: the next fix, or else Open the comic. */
const focusCheck = (items: ReadonlyArray<StoryCheckItem>) => {
	const next = items.find(({ state }) => state === 'open');
	return HtmlCommand.focus(
		next ? StoryFixButton.at(String(next.id)) : OpenComicButton,
		() => Component.noop,
	);
};

/** Which of the AI's steps shows in the form's place, if any (#884, #885, #886). */
const stepOf = (model: ComposerModel): 'questions' | 'outline' | 'check' | null =>
	model.running
		? null
		: model.check !== null
			? 'check'
			: model.onOutline && model.outline !== null
				? 'outline'
				: model.story !== null
					? 'questions'
					: null;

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
		/** The mode it opens in: `/new?mode=strip` opens Quick strip. */
		mode: ComposerModeSchema,
		/** The comic whose next episode this is, with its characters (REQ-499). */
		episodeOf: Schema.NullOr(ComicSchema),
		/** Opened from the library on New episode: a picker chooses the comic (#791). */
		picking: Schema.Boolean,
		/** The comics the picker offers, the newest first. */
		choices: Schema.Array(Schema.Struct({ id: Schema.String, title: Schema.String })),
		/** Where Close goes: the comic or the library New comic was opened over (#791). */
		returnTo: AppRoute,
	}),
	model: ComposerModel,
	message: ComposerMessage,
	events: ComposerEvents,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
	queries: {
		savedStyles: { query: ListSavedStyles, args: () => ({}) },
		status: { query: GetSettingsStatus, args: () => ({}) },
	},
}).make({
	init: ($) => ({
		wide: null,
		mode: $.props.mode,
		source: '',
		...startingLook($.props.episodeOf),
		savedStyle: null,
		generating: false,
		styleRuns: 0,
		generated: null,
		pictureFailed: false,
		styleFailure: null,
		savingStyle: false,
		styleStorageFailed: false,
		styleMenuFor: null,
		confirmingStyle: null,
		episodePickerOpen: false,
		refocus: null,
		deletingStyle: false,
		stripStyle: 'newspaper-strip' as const,
		title: '',
		titleMissing: false,
		settingUpAi: null,
		writing: false,
		writeFailed: false,
		panelCount: null,
		instructions: '',
		// Continue is chosen first: most next episodes follow on (REQ-499-4).
		storyKind: 'continue' as const,
		errors: NO_ERRORS,
		running: false,
		failure: null,
		pending: null,
		story: null,
		outlining: false,
		outline: null,
		onOutline: false,
		outlineEmpty: false,
		made: null,
		check: null,
		fixFailed: false,
		runs: 0,
	}),
	subscriptions: () => [
		HtmlSubscription.onMediaQuery('(min-width: 48em)', (wide) =>
			ComposerMessage.ChangedWide({ wide }),
		),
	],
	update: {
		ChangedWide: ($, { wide }) => $.evolve({ wide }),
		// The address follows the kind, so a reload opens New comic on it again (#789). A new
		// episode's address names its comic, and keeps it.
		PickedMode: ($, { mode }) => {
			const { episodeOf, picking } = $.props;
			// Opened from a comic, the address names that comic and keeps it.
			if (episodeOf !== null && !picking) {
				return $.evolve({ mode });
			}
			const search =
				mode === 'full'
					? {}
					: mode === 'episode'
						? { mode, ...(episodeOf === null ? {} : { episodeOf: episodeOf.id }) }
						: { mode };
			return $.evolve({ mode }).run(Navigation.Composer.replace({ search }).pipe(Command.asNoop));
		},
		Closed: ($) => $.run(Router.replace(AppRoute, $.props.returnTo).pipe(Command.asNoop)),
		OpenedAiSetup: ($, { step }) => $.evolve({ settingUpAi: () => step }),
		SavedAiKey: ($, { modelsSaved }) =>
			modelsSaved
				? $.evolve({ settingUpAi: () => null }).run(focusSubmit)
				: $.evolve({ settingUpAi: () => 'models' as const }),
		ClosedAiSetup: ($, { step }) =>
			$.model.settingUpAi === step
				? $.evolve({ settingUpAi: () => null }).run(focusSubmit)
				: $.model,
		OpenedEpisodePicker: ($) => $.evolve({ episodePickerOpen: true }),
		ClosedEpisodePicker: ($) => $.evolve({ episodePickerOpen: false }),
		// The chosen comic is the address's, so a reload keeps it (#791).
		PickedEpisodeComic: ($, { id }) =>
			$.evolve({ episodePickerOpen: false }).run(
				Navigation.Composer.replace({ search: { mode: 'episode', episodeOf: id } }).pipe(
					Command.asNoop,
				),
			),
		ChangedTitle: ($, { text }) => $.evolve({ title: text, titleMissing: false }),
		FailedWrite: ($) => $.evolve({ writing: false, writeFailed: true }),
		ChangedSource: ($, { text }) =>
			$.evolve({ source: text, errors: clearError($.model, 'source') }),
		PickedStyle: ($, { value }) => {
			// A quick strip has the built-in styles only.
			if ($.model.mode === 'strip') {
				const preset = Schema.decodeUnknownOption(PresetStyleSchema)(value);
				return preset._tag === 'Some' ? $.evolve({ stripStyle: preset.value }) : $.model;
			}
			const errors = clearError($.model, 'customStyle');
			const style = Schema.decodeUnknownOption(ComicStyleSchema)(value);
			if (style._tag === 'Some') {
				return $.evolve({ style: style.value, savedStyle: () => null, errors });
			}
			const saved = savedStylesOf($.queries.savedStyles).find(({ id }) => id === value);
			return saved ? $.evolve({ style: CUSTOM, savedStyle: () => saved.id, errors }) : $.model;
		},
		ChangedCustomStyle: ($, { text }) =>
			$.evolve({ customStyle: text, errors: clearError($.model, 'customStyle') }),
		RequestedStyle: ($) => {
			// One generation at a time (REQ-032, REQ-602-1).
			if ($.model.generating) {
				return $.model;
			}
			const words = $.model.customStyle.trim();
			if (words === '' || words.length > CUSTOM_STYLE_MAX_LENGTH) {
				// Nothing is sent, and the frame stays empty (REQ-602-2).
				return $.evolve({
					errors: { ...$.model.errors, customStyle: words === '' ? 'noWords' : 'tooLong' },
				}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop));
			}
			return $.evolve({
				generating: true,
				styleFailure: () => null,
				pictureFailed: false,
				errors: clearError($.model, 'customStyle'),
				styleRuns: (runs) => runs + 1,
			}).run(
				GenerateStyle.make({ words }).pipe(
					Command.match({
						onSuccess: ({ name, description, picture }) =>
							ComposerMessage.SucceededStyle({ name, description, picture: picture ?? null }),
						onFailure: ({ reason, details }) => ComposerMessage.FailedStyle({ reason, details }),
					}),
				),
			);
		},
		// The new description replaces the words, and focus goes to it (REQ-602-1).
		SucceededStyle: ($, { name, description, picture }) =>
			$.evolve({
				generating: false,
				customStyle: description,
				generated: () => ({ name, picture }),
				pictureFailed: picture === null,
			}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop)),
		// What the user wrote stays (REQ-602-5).
		FailedStyle: ($, { reason, details }) =>
			$.evolve({ generating: false, styleFailure: () => ({ reason, details }) }),
		CancelledStyle: ($) =>
			$.evolve({ generating: false }).run(
				Command.interrupt(GenerateStyle),
				HtmlCommand.focus(GenerateButton, () => Component.noop),
			),
		ClosedStyleFailure: ($) =>
			$.evolve({ styleFailure: () => null }).run(
				HtmlCommand.focus(GenerateButton, () => Component.noop),
			),
		RequestedSaveStyle: ($) => {
			const { generated } = $.model;
			if ($.model.savingStyle || generated === null) {
				return $.model;
			}
			// The description as it reads now: the user may have edited it (REQ-602-4).
			const input = Schema.decodeUnknownOption(SaveStyleInputSchema)({
				name: generated.name,
				description: $.model.customStyle,
				...(generated.picture !== null && { picture: generated.picture }),
			});
			if (input._tag === 'None') {
				return $.evolve({
					errors: { ...$.model.errors, customStyle: customStyleError($.model.customStyle) },
				}).run(HtmlCommand.focus(CustomStyleField, () => Component.noop));
			}
			return $.evolve({ savingStyle: true, styleStorageFailed: false }).run(
				SaveStyle.make({ style: input.value }).pipe(
					Command.match({
						onSuccess: (id) => ComposerMessage.SavedStyle({ id }),
						onFailure: () => ComposerMessage.FailedStyleStorage(),
					}),
					// The new card is listed before it is chosen and focused.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// The saved card is chosen, and Custom is empty again for the next one (REQ-604-1).
		SavedStyle: ($, { id }) =>
			$.evolve({
				savingStyle: false,
				style: CUSTOM,
				savedStyle: () => id,
				customStyle: '',
				generated: () => null,
				pictureFailed: false,
			}).run(focusCard(id)),
		OpenedStyleMenu: ($, { id }) => $.evolve({ styleMenuFor: () => id }),
		ClosedStyleMenu: ($) => $.evolve({ styleMenuFor: () => null }),
		PickedStyleAction: ($, { id, action }) =>
			action === 'delete'
				? $.evolve({ styleMenuFor: () => null, confirmingStyle: () => id })
				: $.evolve({ styleMenuFor: () => null }),
		CancelledStyleDelete: ($) => {
			const id = $.model.confirmingStyle;
			return $.evolve({
				confirmingStyle: () => null,
				refocus: () => (id === null ? null : { menu: id }),
			});
		},
		SettledStyleDialog: ($) => {
			const { refocus } = $.model;
			const next = $.evolve({ refocus: () => null });
			if (refocus === null) {
				return next;
			}
			return next.run(
				refocus === 'card'
					? focusCard(chosenCard(next.model))
					: HtmlCommand.focus(StyleMenuButton.at(refocus.menu), () => Component.noop),
			);
		},
		ConfirmedStyleDelete: ($) => {
			const id = $.model.confirmingStyle;
			if (id === null || $.model.deletingStyle) {
				return $.model;
			}
			return $.evolve({ deletingStyle: true, styleStorageFailed: false }).run(
				DeleteStyle.make({ id }).pipe(
					Command.match({
						onSuccess: () => ComposerMessage.DeletedStyle(),
						onFailure: () => ComposerMessage.FailedStyleStorage(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// A deleted chosen style gives way to Anime, the default (REQ-604-4); focus goes to the
		// chosen card once the dialog has closed, as the deleted one is gone.
		DeletedStyle: ($) => {
			const wasChosen =
				$.model.savedStyle !== null && $.model.savedStyle === $.model.confirmingStyle;
			return $.evolve({
				deletingStyle: false,
				confirmingStyle: () => null,
				refocus: () => 'card' as const,
				...(wasChosen && { style: 'anime' as const, savedStyle: () => null }),
			});
		},
		FailedStyleStorage: ($) =>
			$.evolve({
				savingStyle: false,
				deletingStyle: false,
				confirmingStyle: () => null,
				styleStorageFailed: true,
			}),
		// A browser scrolls only a text box's caret into view, which can leave the box under
		// the pinned "Create comic" bar; the whole box comes into view instead (REQ-485-1).
		FocusedField: ($, { field }) =>
			$.run(
				HtmlCommand.scrollIntoView(FIELD_REFS[field], () => Component.noop, { block: 'nearest' }),
			),
		UpdatedPanelCount: ($, { value }) =>
			$.evolve({ panelCount: value, errors: clearError($.model, 'panelCount') }),
		PickedImageFormat: ($, { value }) => {
			const format = Schema.decodeUnknownOption(ComicModeSchema)(value);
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
			// A new episode with no comic chosen sends nothing; its footer says why (#791).
			if (
				$.model.running ||
				$.model.writing ||
				($.model.mode === 'episode' && $.props.episodeOf === null)
			) {
				return $.model;
			}
			const look = lookOf($.model, savedStylesOf($.queries.savedStyles));
			// A written comic needs no AI and no key: it is made here, empty (REQ-494-2).
			if ($.model.mode === 'written') {
				const described =
					look.style !== CUSTOM ||
					Schema.decodeUnknownOption(CustomStyleSchema)(look.customStyle)._tag === 'Some';
				const input = Schema.decodeUnknownOption(WrittenComicInputSchema)({
					title: $.model.title,
					style: look.style,
					...(look.style === CUSTOM && described && { customStyle: look.customStyle }),
					imageFormat: $.model.imageFormat,
				});
				const titleMissing = $.model.title.trim() === '' || described;
				return input._tag === 'None'
					? $.evolve({
							titleMissing,
							writeFailed: false,
							errors: {
								...$.model.errors,
								customStyle: described ? null : customStyleError(look.customStyle),
							},
						}).run(
							titleMissing
								? HtmlCommand.focus(TitleField, () => Component.noop)
								: HtmlCommand.focus(CustomStyleField, () => Component.noop),
						)
					: $.evolve({ writing: true, writeFailed: false }).run(
							CreateWrittenComic.make({ input: input.value, ...episodeArgs($.props) }).pipe(
								Command.match({
									// The user wrote every word: there is no story of the AI's to check.
									onSuccess: (comicId) =>
										ComposerMessage.SucceededCreate({ comicId, check: false }),
									onFailure: () => ComposerMessage.FailedWrite(),
								}),
								// The library has the comic before its address opens, so it is found.
								Command.afterRefetch('10 seconds'),
							),
						);
			}
			const request = toRequest({ ...$.model, ...look });
			if (request._tag === 'Invalid') {
				// Invalid input is marked next to its field, and nothing is sent (REQ-007).
				// Focus goes to the first field that says why, so pressing the dimmed button is heard (#789).
				const invalid =
					request.errors.source !== null
						? FIELD_REFS.source
						: request.errors.instructions
							? FIELD_REFS.instructions
							: null;
				const marked = $.evolve({ errors: request.errors, failure: null });
				return invalid === null
					? marked
					: marked.run(HtmlCommand.focus(invalid, () => Component.noop));
			}
			const asks = asksAboutStory(request.input);
			return $.evolve({
				errors: NO_ERRORS,
				running: true,
				failure: null,
				runs: (runs) => runs + 1,
				pending: asks ? request.input : null,
			}).run(
				asks
					? AskStoryQuestions.make({ input: request.input, ...episodeArgs($.props) }).pipe(
							Command.map((asked) => ComposerMessage.GotStoryQuestions(asked)),
						)
					: createComic(request.input, $.props),
			);
		},
		// Nothing to ask: the comic is written at once. Else the questions take the form's place.
		GotStoryQuestions: ($, { found, questions }) => {
			const { pending } = $.model;
			if (pending === null || !$.model.running) {
				return $.model;
			}
			// Nothing to ask: on to the outline (#885).
			return questions.length === 0
				? $.evolve({ outlining: true }).run(askOutline(pending, $.props))
				: $.evolve({
						running: false,
						story: { found, questions, picks: questions.map(() => 0) },
					}).run(HtmlCommand.focus(FirstStoryAnswer, () => Component.noop));
		},
		PickedStoryAnswer: ($, { question, answer }) =>
			$.model.story === null
				? $.model
				: $.evolve({
						story: {
							...$.model.story,
							picks: $.model.story.picks.map((pick, index) => (index === question ? answer : pick)),
						},
					}),
		AnsweredStory: ($, { skipped }) => {
			const { pending, story } = $.model;
			if (pending === null || story === null || stepOf($.model) !== 'questions') {
				return $.model;
			}
			// "Skip questions" goes on with the recommendations, each question's first answer.
			const answers = story.questions.flatMap(({ question, answers: [first, ...rest] }, index) => {
				const answer = skipped ? first : ([first, ...rest][story.picks[index] ?? 0] ?? first);
				return answer === undefined ? [] : [{ question: cut(question), answer: cut(answer) }];
			});
			const answered = { ...pending, answers };
			// Back from the outline and on again: it is as the user left it (#885).
			return $.model.outline !== null
				? $.evolve({ pending: answered, onOutline: true }).run(focusOutline)
				: $.evolve({
						running: true,
						outlining: true,
						runs: (runs) => runs + 1,
						pending: answered,
					}).run(askOutline(answered, $.props));
		},
		// No outline: the comic is written at once. Else it takes the form's place.
		GotOutline: ($, { pages }) => {
			const { pending } = $.model;
			if (pending === null || !$.model.running || !$.model.outlining) {
				return $.model;
			}
			return pages.length === 0
				? $.evolve({ pending: null, story: null, outlining: false }).run(
						createComic(pending, $.props),
					)
				: $.evolve({
						running: false,
						outlining: false,
						outline: rowsOf(pages),
						onOutline: true,
					}).run(focusOutline);
		},
		ChangedOutlineLine: ($, { id, text }) =>
			$.evolve({
				outline: (rows) => rows && changeRow(rows, id, { line: text }),
				outlineEmpty: false,
			}),
		PickedOutlinePanels: ($, { id, value }) =>
			Option.match(Schema.decodeUnknownOption(OutlinePanelsSchema)(Number(value)), {
				onNone: () => $.model,
				onSome: (panels) =>
					$.evolve({ outline: (rows) => rows && changeRow(rows, id, { panels }) }),
			}),
		MovedOutlinePage: ($, { id, by }) =>
			$.evolve({ outline: (rows) => rows && moveRow(rows, id, by) }),
		// The row goes, and its button with it: focus goes to Add page.
		DeletedOutlinePage: ($, { id }) =>
			$.evolve({ outline: (rows) => rows && deleteRow(rows, id) }).run(
				HtmlCommand.focus(AddOutlinePage, () => Component.noop),
			),
		AddedOutlinePage: ($) =>
			$.evolve({ outline: (rows) => rows && addRow(rows) }).run(
				HtmlCommand.focus(LastOutlineLine, () => Component.noop),
			),
		LeftOutline: ($) =>
			$.model.story === null
				? $.model
				: $.evolve({ onOutline: false, outlineEmpty: false }).run(
						HtmlCommand.focus(FirstStoryAnswer, () => Component.noop),
					),
		WroteOutline: ($) => {
			const { pending, outline } = $.model;
			if (pending === null || outline === null || stepOf($.model) !== 'outline') {
				return $.model;
			}
			const pages = outlineFrom(outline);
			return pages.length === 0
				? $.evolve({ outlineEmpty: true }).run(focusOutline)
				: $.evolve({
						running: true,
						runs: (runs) => runs + 1,
						pending: null,
						story: null,
						outline: null,
						onOutline: false,
					}).run(createComic({ ...pending, outline: pages }, $.props));
		},
		// The card goes, so focus goes back to the button that started it (forms.md). The
		// questions go the same way: Back and Escape leave them for the form (#884).
		// The comic is written: stopping its check opens it.
		CancelledCreate: ($) =>
			$.model.made !== null
				? $.run(Command.interrupt(CheckStory), goTo($.model.made))
				: $.evolve({
						running: false,
						pending: null,
						story: null,
						outlining: false,
						outline: null,
						onOutline: false,
						outlineEmpty: false,
					}).run(
						Command.interrupt(CreateComic),
						Command.interrupt(AskStoryQuestions),
						Command.interrupt(OutlineStory),
						focusSubmit,
					),
		ClosedFailure: ($) => $.evolve({ failure: null }).run(focusSubmit),
		// The card stays until the workspace opens in its place, or the story check does (#886).
		SucceededCreate: ($, { comicId, check }) =>
			check
				? $.evolve({ made: comicId, runs: (runs) => runs + 1 }).run(
						CheckStory.make({ comicId }).pipe(
							Command.map(({ checks }) => ComposerMessage.GotStoryCheck({ checks })),
						),
					)
				: $.run(goTo(comicId)),
		// Nothing to report: the comic opens as it always did.
		GotStoryCheck: ($, { checks }) => {
			const { made } = $.model;
			if (made === null || !$.model.running) {
				return $.model;
			}
			const items = checks.map((check, id) => ({ id, ...check, state: 'open' as const }));
			return items.length === 0
				? $.run(goTo(made))
				: $.evolve({ running: false, check: items }).run(focusCheck(items));
		},
		// One fix at a time, each one write: the panel gets the text of the fix's step.
		PressedStoryFix: ($, { id }) => {
			const { made, check } = $.model;
			const item = check?.find((each) => each.id === id);
			if (made === null || !check || item?.state !== 'open' || check.some(fixing)) {
				return $.model;
			}
			return $.evolve({ check: withState(check, id, 'fixing'), fixFailed: false }).run(
				RestoreText.make({ comicId: made, state: item.step.after }).pipe(
					Command.match({
						onSuccess: () => ComposerMessage.AppliedStoryFix({ id }),
						onFailure: () => ComposerMessage.FailedStoryFix({ id }),
					}),
				),
			);
		},
		AppliedStoryFix: ($, { id }) => {
			const check = withState($.model.check ?? [], id, 'fixed');
			return $.evolve({ check }).run(focusCheck(check));
		},
		FailedStoryFix: ($, { id }) =>
			$.evolve({
				check: (check) => check && withState(check, id, 'open'),
				fixFailed: true,
			}),
		// With nothing left to look at, the comic opens.
		IgnoredStory: ($, { id }) => {
			const { made, check } = $.model;
			if (made === null || !check) {
				return $.model;
			}
			const left = check.filter((item) => item.id !== id);
			return left.length === 0
				? $.run(goTo(made))
				: $.evolve({ check: left }).run(focusCheck(left));
		},
		// The fixes made go to the App, which opens the editor with them to undo.
		OpenedComic: ($) => {
			const { made, check } = $.model;
			if (made === null) {
				return $.model;
			}
			const steps = (check ?? []).filter(({ state }) => state === 'fixed').map(({ step }) => step);
			return steps.length === 0
				? $.run(goTo(made))
				: $.emit(ComposerEvents.FixedStory({ comicId: made, steps })).run(goTo(made));
		},
		FailedCreate: ($, { reason, details }) =>
			$.evolve({ running: false, failure: { reason, details } }),
	},
	head: ($) => [Head.title($.props.title)],
	view: (h, model) => {
		const card = (activity: Activity) =>
			ActivityCard(h, {
				// Reading the article and writing the comic are two cards, each announced (#884).
				key: `${model.made !== null ? 'check' : model.pending === null ? 'create' : model.outlining ? 'outline' : 'read'}-${model.runs}-${activity._tag}`,
				props: { activity },
				onEmit: {
					Cancelled: () => ComposerMessage.CancelledCreate(),
					TriedAgain: () => ComposerMessage.Submitted(),
					Closed: () => ComposerMessage.ClosedFailure(),
				},
			});

		// New comic is a dialog over the library (#789): Close and Escape go back to it, and a
		// press outside asks nothing, so a slip never loses what was typed.
		const shell = <R>(
			content: (
				initial: View.Part<string, [], never>,
			) => View.Children<typeof ComposerMessage.Type, R>,
		) =>
			Dialog(h, {
				// The first focus waits for the width: a phone opens at the top, not at a field far down
				// the form, and shows no keyboard (#1006).
				props: {
					open: true,
					disablePointerDismissal: true,
					id: newComicDialogId(model.mode),
					initialFocus: model.wide !== null,
				},
				onEmit: {
					RequestedOpen: () => undefined,
					// While a comic is being made, Escape stops it here rather than leaving; the
					// card says to stay (forms.md, "Loading and errors").
					RequestedClose: () =>
						model.running || model.story !== null || model.outline !== null
							? ComposerMessage.CancelledCreate()
							: ComposerMessage.Closed(),
					Settled: () => undefined,
				},
				view: (dialog) =>
					h.div(
						dialog.portal(h.div)?.children(
							dialog.backdrop(h.div.class(kit.backdrop)) ?? null,
							dialog.popup(h.div.class(styles.dialog)).children(
								h.div
									.class(styles.top)
									.children(
										dialog.title(h.h2.class(styles.title)).children(h.props.title),
										dialog.close(h.button.class(kit.button)).children(m.close()),
									),
								...content(dialog.initialFocus),
								// Outside the form: a form in a form would send both.
								aiSetupDialog(h, {
									step: model.settingUpAi,
									onKeySaved: (modelsSaved) => ComposerMessage.SavedAiKey({ modelsSaved }),
									onClose: (step) => ComposerMessage.ClosedAiSetup({ step }),
								}),
							),
						),
					),
			});

		const { episodeOf } = h.props;
		// Opened from a comic it offers that comic's episode; else every kind, New episode last.
		const modes = episodeOf !== null && !h.props.picking ? EPISODE_MODES : MODES;
		const sourceError = model.errors.source === null ? null : SOURCE_ERRORS[model.errors.source]();
		const showCount = storyCountShown(model.source, STORY_MAX_LENGTH);
		// A new episode from the library needs its comic first, or a comic to exist (#791).
		const missing: Missing | null =
			model.mode === 'episode' && h.props.episodeOf === null
				? h.props.choices.length === 0
					? 'anyComic'
					: 'comic'
				: missingOf(model);
		// A written comic is made without the AI; the others would only fail (#1001).
		const needed = model.mode === 'written' ? null : neededByAi(h.queries.status);
		const storyLength = model.source.trim().length;
		const number = new Intl.NumberFormat(getLocale());
		const instructionsLength = model.instructions.length;

		const saved = savedStylesOf(h.queries.savedStyles);
		// A quick strip has the built-in styles only; the others add Your styles and Custom.
		const ownStyles = model.mode !== 'strip';
		const styleValues: ReadonlyArray<string> = [
			...PresetStyleSchema.literals,
			...(ownStyles ? [...saved.map(({ id }) => id), CUSTOM] : []),
		];
		const describing = ownStyles && model.style === CUSTOM && model.savedStyle === null;
		const customLength = model.customStyle.length;
		const customError =
			model.errors.customStyle === null ? null : CUSTOM_STYLE_ERRORS[model.errors.customStyle]();
		const confirmingStyle = saved.find(({ id }) => id === model.confirmingStyle);

		/** A 4:3 picture, or the empty frame where one would be; a screen reader skips both (REQ-344-2). */
		const stylePicture = (key: string, src: string | null) =>
			src === null
				? h.span.class(styles.emptyFrame).attr('aria-hidden', 'true')
				: h.span.class(styles.pictureFrame).children(
						StoredImage(h, {
							key: `picture-${key}`,
							props: { src, alt: '', width: 1536, height: 1024 },
						}),
					);

		const styleCard = (
			group: StyleGroup,
			card: {
				value: string;
				name: string;
				description: string;
				picture: CardPicture;
			},
		) =>
			group
				.radio({
					element: h.button
						.class(styles.styleCard)
						.key(card.value)
						.ref(StyleCard.at(card.value))
						// Named by the style alone; its description describes it (REQ-344-1).
						.attrs({
							'aria-labelledby': `style-${card.value}-name`,
							'aria-describedby': `style-${card.value}-description`,
						}),
					value: card.value,
				})
				.children(
					'bundled' in card.picture
						? h.img.class(styles.stylePicture).attrs({
								src: card.picture.bundled,
								alt: '',
								loading: 'lazy',
								width: '400',
								height: '300',
							})
						: stylePicture(card.picture.key, card.picture.src),
					h.span.class(styles.styleName).children(
						group.indicator({
							element: h.span.class(styles.indicator),
							value: card.value,
							keepMounted: true,
						}),
						h.span.attr('id', `style-${card.value}-name`).children(card.name),
					),
					h.span
						.class(styles.styleDescription)
						.attr('id', `style-${card.value}-description`)
						.children(card.description),
				);

		/** A saved style's card, with its menu beside it: Delete style asks first (REQ-604-4). */
		const savedCard = (group: StyleGroup, style: SavedStyle) =>
			h.div
				.key(`saved-${style.id}`)
				.class(styles.savedCard)
				.children(
					styleCard(group, {
						value: style.id,
						name: style.name,
						description: style.description,
						picture: { key: style.id, src: style.picture ?? null },
					}),
					Menu(h, {
						key: `style-menu-${style.id}`,
						props: {
							open: model.styleMenuFor === style.id,
							items: STYLE_ACTIONS.map(({ value, label }) => ({ value, label: label() })),
						},
						onEmit: {
							RequestedOpen: () => ComposerMessage.OpenedStyleMenu({ id: style.id }),
							RequestedClose: () => ComposerMessage.ClosedStyleMenu(),
							Picked: ({ value }) =>
								ComposerMessage.PickedStyleAction({ id: style.id, action: value }),
							Highlighted: () => undefined,
							RequestedQuery: () => undefined,
							Settled: () => undefined,
						},
						view: (parts) =>
							h.div.class(styles.styleMenu).children(
								parts
									.trigger({
										element: h.button.class(kit.button).ref(StyleMenuButton.at(style.id)),
									})
									.attr('aria-label', m.moreForStyle({ name: style.name }))
									.children(m.more()),
								parts
									.positioner(h.div.class(styles.positioner))
									.children(
										parts
											.popup(h.div.class(kit.popup))
											.children(
												STYLE_ACTIONS.map(({ value, label }) =>
													parts.item({ element: h.div.class(kit.item), value }).children(label()),
												),
											),
									),
							),
					}),
				);

		const styleActivity = (activity: Activity) =>
			ActivityCard(h, {
				key: `style-${model.styleRuns}-${activity._tag}`,
				props: { activity },
				onEmit: {
					Cancelled: () => ComposerMessage.CancelledStyle(),
					TriedAgain: () => ComposerMessage.RequestedStyle(),
					Closed: () => ComposerMessage.ClosedStyleFailure(),
				},
			});

		// The Custom card's description, and Generate style beside it (REQ-97-1, REQ-602).
		const customField = h.div.class(styles.field).children(
			h.label
				.class(styles.label)
				.attr('for', 'composer-custom-style')
				.children(m.describeYourStyle()),
			h.textarea
				.ref(CustomStyleField)
				.class(kit.textarea)
				.attrs({
					id: 'composer-custom-style',
					rows: '4',
					required: '',
					'aria-describedby': [
						'composer-custom-style-hint',
						'composer-custom-style-count',
						customError === null ? null : 'composer-custom-style-error',
					]
						.filter((id) => id !== null)
						.join(' '),
					'aria-invalid': customError === null ? 'false' : 'true',
				})
				.value(model.customStyle)
				.on('input', ({ value }) => ComposerMessage.ChangedCustomStyle({ text: value })),
			h.p
				.class(styles.hint)
				.attr('id', 'composer-custom-style-hint')
				.children(m.generateStyleHint()),
			// Part of the description and no live region: it follows typing (REQ-97-1).
			h.p
				.class(customLength > CUSTOM_STYLE_MAX_LENGTH ? styles.countOver : styles.hint)
				.attr('id', 'composer-custom-style-count')
				.children(
					m.createComicStoryCount({
						count: number.format(customLength),
						max: number.format(CUSTOM_STYLE_MAX_LENGTH),
					}),
				),
			customError === null
				? null
				: h.p.class(styles.error).attr('id', 'composer-custom-style-error').children(customError),
			model.pictureFailed
				? h.p.class(styles.notice).attr('role', 'status').children(m.stylePictureFailed())
				: null,
			model.generating
				? styleActivity({
						_tag: 'Running',
						description: m.generatingStyle(),
						announcement: m.generatingStyleAnnouncement(),
						note: m.stayOnPage(),
						notify: false,
					})
				: model.styleFailure === null
					? null
					: styleActivity({
							_tag: 'Failed',
							title: m.generationFailedStyleTitle(),
							...failureWords(model.styleFailure.reason, h.reads.preferences.provider),
							details: model.styleFailure.details,
						}),
			// While it works, the card stands in for the button, so it can't be pressed again.
			model.generating
				? null
				: h.div.class(styles.styleActions).children(
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.ref(GenerateButton)
							.on('click', ComposerMessage.RequestedStyle())
							.children(model.generated === null ? m.generateStyle() : m.generateStyleAgain()),
						// Only a generated style can be saved: it has a name and a picture (REQ-604-2).
						model.generated === null
							? null
							: h.button
									.class(kit.button)
									.attr('type', 'button')
									.attr('aria-disabled', model.savingStyle ? 'true' : 'false')
									.on('click', ComposerMessage.RequestedSaveStyle())
									.children(m.saveStyle()),
					),
		);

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
								group.radio({ element: h.button.class(kit.radio).key(value), value }).children(
									group.indicator({
										element: h.span.class(kit.dot),
										value,
										keepMounted: true,
									}),
									label(),
								),
							),
						),
			}),
		);

		// The mode, Panels or Pages, with a line on what the chosen one means (#895). Each choice is
		// described by its own line, so a screen reader hears it on the choice it reaches.
		const formatField = h.div.class(styles.field).children(
			h.span.class(styles.label).attr('id', 'composer-format-label').children(m.comicMode()),
			RadioGroup(h, {
				key: 'image-format',
				props: {
					value: model.imageFormat,
					items: COMIC_MODES.map(({ value }) => ({ value })),
				},
				onEmit: {
					Picked: ({ value }) => ComposerMessage.PickedImageFormat({ value }),
				},
				view: (group) =>
					group
						.root(h.div.class(styles.choices).attr('aria-labelledby', 'composer-format-label'))
						.children(
							COMIC_MODES.map(({ value, label }) =>
								group
									.radio({
										element: h.button
											.class(kit.radio)
											.key(value)
											.attr('aria-describedby', modeHintId(value)),
										value,
									})
									.children(
										group.indicator({
											element: h.span.class(kit.dot),
											value,
											keepMounted: true,
										}),
										label(),
									),
							),
						),
			}),
			COMIC_MODES.map(({ value, hint }) =>
				h.p
					.class(styles.hint)
					.key(value)
					.attrs({ id: modeHintId(value), ...(value !== model.imageFormat && { hidden: '' }) })
					.children(hint()),
			),
		);

		// The source: a link, a story or both, in one field.
		const sourceField = (initial: View.Part<string, [], never>) =>
			h.div.class(styles.field).children(
				h.label.class(styles.label).attr('for', 'composer-source').children(m.source()),
				(model.wide
					? initial(h.textarea.ref(FIELD_REFS.source))
					: h.textarea.ref(FIELD_REFS.source)
				)
					.on('focus', ComposerMessage.FocusedField({ field: 'source' }))
					.class(kit.textarea)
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

		const titleField = (initial: View.Part<string, [], never>) =>
			h.div.class(styles.field).children(
				h.label.class(styles.label).attr('for', 'composer-title').children(m.titleLabel()),
				(model.wide ? initial(h.input) : h.input)
					.class(kit.field)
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

		// The style column: the cards, and Custom's description under them.
		const styleChoice = () => [
			// The style: a grid of pictures, one stop for Tab, the arrows pick (REQ-306-1).
			h.section
				.class(styles.styles)
				.attr('aria-labelledby', 'composer-style-title')
				.children(
					h.h3
						.class(styles.sectionTitle)
						.attr('id', 'composer-style-title')
						.children(m.comicStyles()),
					model.styleStorageFailed
						? h.p.class(styles.error).attr('role', 'alert').children(m.styleNotKept())
						: null,
					RadioGroup(h, {
						key: 'style',
						props: {
							value: chosenCard(model),
							required: true,
							items: styleValues.map((value) => ({ value })),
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
										styleCard(group, {
											value,
											name: STYLES[value].name(),
											description: STYLES[value].description(),
											picture: { bundled: `/styles/${value}.webp` },
										}),
									),
									ownStyles && saved.length > 0
										? h.h4
												.class(styles.ownStyles)
												.attr('id', 'composer-own-styles')
												.children(m.yourStyles())
										: null,
									ownStyles ? saved.map((style) => savedCard(group, style)) : [],
									ownStyles
										? styleCard(group, {
												value: CUSTOM,
												name: m.styleCustomName(),
												description: m.styleCustomDescription(),
												picture: {
													key: `custom-${model.styleRuns}`,
													src: model.generated?.picture
														? `data:image/webp;base64,${model.generated.picture}`
														: null,
												},
											})
										: null,
								),
					}),
				),
			describing ? customField : null,
		];

		// Two columns from the breakpoint: the styles, then the rest, ending with Create comic (#789).
		const form = (initial: View.Part<string, [], never>) =>
			h.form
				.class(styles.form)
				.attr('novalidate', '')
				.on('submit', ComposerMessage.Submitted())
				.children(
					h.div.class(styles.fields).children(
						h.div
							.class(styles.styleColumn)
							.attr('data-waiting', model.running ? '' : undefined)
							.children(
								// While the comic is written, a strip to read takes the styles' place (#823).
								...(model.running ? [waitingStrip(h)] : styleChoice()),
							),
						h.div
							.class(styles.rest)
							// Its fields are disabled while the comic is made, so nothing in this scroll
							// box takes focus: the box does, for the keyboard to scroll it (#943).
							.attrs(
								model.running
									? { tabindex: '0', role: 'group', 'aria-label': m.composerDetailsLabel() }
									: {},
							)
							.children(
								// What was typed stays in view while the AI works, and can't be changed
								// (#790). The scroll box is outside it: axe counts nothing inside a disabled
								// fieldset as able to take focus.
								h.fieldset
									.class(styles.fields)
									.attrs(model.running ? { disabled: '' } : {})
									.children(
										model.mode === 'strip'
											? h.p.class(styles.hint).children(m.quickStripHint())
											: null,
										model.mode === 'written'
											? h.p.class(styles.hint).children(m.writeMyOwnHint())
											: null,
										model.mode === 'episode' ? storyKindField : null,
										// A written comic starts from its title (REQ-494-1); a continued episode from the
										// earlier panels (REQ-499-4); the others from a source.
										model.mode === 'written'
											? titleField(initial)
											: model.mode === 'episode' && model.storyKind === 'continue'
												? null
												: sourceField(initial),
										// The panel count, image format and instructions, always shown (#789). A quick strip
										// has none: no title, instructions, panel count or image format (REQ-583-1).
										model.mode === 'strip'
											? null
											: model.mode === 'written'
												? formatField
												: [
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
																	Updated: ({ value }) =>
																		ComposerMessage.UpdatedPanelCount({ value }),
																	Committed: ({ value }) =>
																		ComposerMessage.UpdatedPanelCount({ value }),
																},
																view: (field) =>
																	field.root(h.div).children(
																		field.input(
																			h.input.class(kit.field).attrs({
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
																.on(
																	'focus',
																	ComposerMessage.FocusedField({ field: 'instructions' }),
																)
																.class(kit.textarea)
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
													],
									),
							),
					),
					// The footer, pinned so a phone sees it without scrolling past the styles
					// (REQ-296-2): Create comic, or the AI's progress or failure in its place (#790).
					h.div.class(submitStyles.submitBar).children(
						model.running
							? card({
									_tag: 'Running',
									description:
										model.made !== null
											? m.checkingStory()
											: model.pending === null
												? m.creatingComicProgress()
												: model.outlining
													? m.writingOutline()
													: m.readingArticle(),
									announcement:
										model.made !== null
											? m.checkingStoryAnnouncement()
											: model.pending === null
												? m.creatingComicAnnouncement()
												: model.outlining
													? m.writingOutlineAnnouncement()
													: m.readingArticleAnnouncement(),
									note: m.stayOnPage(),
									notify: true,
								})
							: model.failure !== null
								? card({
										_tag: 'Failed',
										title: m.generationFailedComicTitle(),
										...failureWords(model.failure.reason, h.reads.preferences.provider),
										details: model.failure.details,
									})
								: [
										aiNeedsLine(h, needed, (step) => ComposerMessage.OpenedAiSetup({ step })),
										// Dimmed, yet it can be focused and pressed, to say why (#789).
										missing === null
											? null
											: h.p
													.class(styles.hint)
													.attr('id', 'composer-missing')
													.children(MISSING[missing]()),
										h.button
											.class(kit.primary)
											.attrs({
												type: 'submit',
												...(missing === null
													? {}
													: { 'data-incomplete': 'true', 'aria-describedby': 'composer-missing' }),
											})
											.ref(SubmitButton)
											.children(m.createComicSubmit()),
									],
					),
				);

		const styleDialog = confirmDialog(h, {
			open: confirmingStyle !== undefined,
			title: m.deleteStyleTitle({ name: confirmingStyle?.name ?? '' }),
			description: m.deleteStyleDescription(),
			confirm: m.deleteStyle(),
			onCancel: () => ComposerMessage.CancelledStyleDelete(),
			onConfirm: ComposerMessage.ConfirmedStyleDelete(),
			onSettled: ComposerMessage.SettledStyleDialog(),
		});

		const choices = h.props.choices;
		const episodePicker =
			// With no comic to pick, the footer says to make one first.
			choices.length === 0
				? null
				: Select(h, {
						key: 'episode-comic',
						props: {
							open: model.episodePickerOpen,
							items: choices.map(({ id, title }) => ({ value: id, label: title })),
							value: episodeOf?.id ?? null,
						},
						onEmit: {
							RequestedOpen: () => ComposerMessage.OpenedEpisodePicker(),
							RequestedClose: () => ComposerMessage.ClosedEpisodePicker(),
							Picked: ({ value }) => ComposerMessage.PickedEpisodeComic({ id: String(value) }),
							Settled: () => undefined,
						},
						view: (select) =>
							h.div
								.class(styles.field)
								.children(
									select.label(h.div.class(styles.label)).children(m.charactersFrom()),
									select
										.trigger(h.button.class(kit.field).attr('type', 'button'))
										.children(
											episodeOf === null
												? h.span.children(m.pickEpisodeComic())
												: select.value(h.span),
										),
									select
										.positioner(h.div)
										.children(
											select
												.popup(h.div.class(kit.popup))
												.children(
													model.episodePickerOpen &&
														choices.map(({ id, title }) =>
															select
																.item({ element: h.div.class(kit.item), value: id })
																.children(select.itemText(h.div).children(title)),
														),
												),
										),
								),
					});

		const step = stepOf(model);
		// The story check (#886): what a reader would notice, each with its fix and Ignore.
		const checkStep = (items: ReadonlyArray<StoryCheckItem>) =>
			h.section
				.class(styles.story)
				.attr('aria-labelledby', 'composer-check-title')
				.children(
					h.h3
						.class(styles.sectionTitle)
						.attr('id', 'composer-check-title')
						.children(m.storyCheckTitle()),
					h.p.class(styles.hint).children(m.storyCheckHint()),
					h.ul.class(styles.checks).children(
						items.map(({ id, problem, why, fix, state }) => {
							const problemId = `composer-check-${id}`;
							return h.li
								.class(styles.check)
								.key(String(id))
								.children(
									h.div.children(
										h.p.class(styles.problem).attr('id', problemId).children(problem),
										why === '' ? null : h.p.class(styles.hint).children(why),
									),
									state === 'fixed'
										? h.p.class(styles.fixed).attr('role', 'status').children(m.storyFixed())
										: h.div.class(styles.checkActions).children(
												h.button
													.class(kit.button)
													.attrs({ type: 'button', 'aria-label': m.ignoreProblem({ problem }) })
													.on('click', ComposerMessage.IgnoredStory({ id }))
													.children(m.ignore()),
												h.button
													.class(kit.primary)
													.ref(StoryFixButton.at(String(id)))
													.attrs({ type: 'button', 'aria-describedby': problemId })
													.on('click', ComposerMessage.PressedStoryFix({ id }))
													.children(fix),
											),
								);
						}),
					),
					model.fixFailed
						? h.p.class(styles.error).attr('role', 'alert').children(m.storyFixFailed())
						: null,
					h.div
						.class(styles.storyActions)
						.children(
							h.button
								.class(kit.primary)
								.ref(OpenComicButton)
								.attr('type', 'button')
								.on('click', ComposerMessage.OpenedComic())
								.children(m.openTheComic()),
						),
				);
		// The outline (#885): a row per page, with its line, its number of panels and its moves.
		const outlineStep = (rows: ReadonlyArray<OutlineRow>) =>
			h.form
				.class(styles.story)
				.attrs({ 'aria-labelledby': 'composer-outline-title', novalidate: '' })
				.on('submit', ComposerMessage.WroteOutline())
				.children(
					h.h3
						.class(styles.sectionTitle)
						.attr('id', 'composer-outline-title')
						.children(m.outlineTitle()),
					h.p.class(styles.hint).children(m.outlineHint()),
					h.ol.class(styles.outline).children(
						rows.map(({ id, line, panels }, at) => {
							const number = at + 1;
							const lineId = `composer-outline-line-${id}`;
							const input = h.input.class(kit.field);
							const mover = (by: -1 | 1, label: string, text: string) =>
								h.button
									.class(kit.button)
									.key(`move-${by}`)
									.attrs({
										type: 'button',
										'aria-label': label,
										...(rows[at + by] === undefined ? { disabled: '' } : {}),
									})
									.on('click', ComposerMessage.MovedOutlinePage({ id, by }))
									.children(text);
							return h.li
								.class(styles.outlineRow)
								.key(String(id))
								.children(
									h.label
										.class(styles.label)
										.attr('for', lineId)
										.children(m.pageNumber({ number })),
									(at === 0
										? input.ref(FirstOutlineLine)
										: at === rows.length - 1
											? input.ref(LastOutlineLine)
											: input
									)
										.attrs({
											id: lineId,
											type: 'text',
											maxlength: String(OUTLINE_LINE_MAX_LENGTH),
											...(model.outlineEmpty
												? { 'aria-invalid': 'true', 'aria-describedby': 'composer-outline-error' }
												: {}),
										})
										.value(line)
										.on('input', ({ value }) =>
											ComposerMessage.ChangedOutlineLine({ id, text: value }),
										),
									RadioGroup(h, {
										key: `panels-${id}`,
										props: {
											value: String(panels),
											items: OutlinePanelsSchema.literals.map((count) => ({
												value: String(count),
											})),
										},
										onEmit: {
											Picked: ({ value }) => ComposerMessage.PickedOutlinePanels({ id, value }),
										},
										view: (group) =>
											group
												.root(
													h.div
														.class(styles.outlinePanels)
														.attr('aria-label', m.outlinePanels({ number })),
												)
												.children(
													h.span.attr('aria-hidden', 'true').children(m.outlinePanelsLabel()),
													OutlinePanelsSchema.literals.map((count) =>
														group
															.radio({
																element: h.button
																	.class(kit.radio)
																	.attr('type', 'button')
																	.key(String(count)),
																value: String(count),
															})
															.children(
																group.indicator({
																	element: h.span.class(kit.dot),
																	value: String(count),
																	keepMounted: true,
																}),
																String(count),
															),
													),
												),
									}),
									h.div.class(styles.outlineMoves).children(
										mover(-1, m.movePageUp({ number }), m.moveUp()),
										mover(1, m.movePageDown({ number }), m.moveDown()),
										h.button
											.class(kit.button)
											.attrs({
												type: 'button',
												'aria-label': m.deleteOutlinePage({ number }),
												...(rows.length <= 1 ? { disabled: '' } : {}),
											})
											.on('click', ComposerMessage.DeletedOutlinePage({ id }))
											.children(m.delete()),
									),
								);
						}),
					),
					model.outlineEmpty
						? h.p
								.class(styles.error)
								.attrs({ id: 'composer-outline-error', role: 'alert' })
								.children(m.outlineEmpty())
						: null,
					h.div.children(
						h.button
							.class(kit.button)
							.ref(AddOutlinePage)
							.attrs({ type: 'button', ...(canAddRow(rows) ? {} : { disabled: '' }) })
							.on('click', ComposerMessage.AddedOutlinePage())
							.children(m.addPage()),
					),
					h.div.class(styles.storyActions).children(
						h.button
							.class(kit.button)
							.attr('type', 'button')
							.on(
								'click',
								model.story === null
									? ComposerMessage.CancelledCreate()
									: ComposerMessage.LeftOutline(),
							)
							.children(m.backToForm()),
						h.button.class(kit.primary).attr('type', 'submit').children(m.writePanels()),
					),
				);

		return shell((initial) => [
			// The closed dialog still draws its wrapper; this keeps it out of the grid's gaps.
			h.div.class(styles.dialogHost).children(styleDialog),
			model.writeFailed
				? h.p.class(styles.error).attr('role', 'alert').children(m.comicNotWritten())
				: null,
			// The earlier comic, whose characters the new one keeps (REQ-499-1): chosen in a picker
			// when New episode was opened from the library (#791).
			model.mode !== 'episode' && !(episodeOf !== null && !h.props.picking)
				? null
				: h.props.picking
					? episodePicker
					: h.p
							.class(styles.from)
							.children(
								h.span.class(styles.fromLabel).children(m.charactersFrom()),
								' ',
								h.strong.children(episodeOf === null ? '' : titleOf(episodeOf)),
							),
			model.mode === 'episode' && episodeOf !== null
				? h.ul
						.class(styles.cast)
						.attr('aria-label', m.charactersFromTitle({ title: titleOf(episodeOf) }))
						.children(episodeOf.characters.map(({ id, name }) => h.li.key(id).children(name)))
				: null,
			step === 'outline' && model.outline !== null ? outlineStep(model.outline) : null,
			step === 'check' && model.check !== null ? checkStep(model.check) : null,
			step !== 'questions' || model.story === null
				? null
				: h.form
						.class(styles.story)
						.attr('aria-labelledby', 'composer-story-title')
						.on('submit', ComposerMessage.AnsweredStory({ skipped: false }))
						.children(
							h.h3
								.class(styles.sectionTitle)
								.attr('id', 'composer-story-title')
								.children(m.storyQuestionsTitle()),
							model.story.found === ''
								? null
								: h.p
										.class(styles.found)
										.children(h.strong.children(m.storyFound()), ' ', model.story.found),
							h.div.class(styles.storyQuestions).children(
								QuestionList(h, {
									id: 'composer-story-question',
									questions: model.story.questions,
									picks: model.story.picks,
									onPick: (question, answer) =>
										ComposerMessage.PickedStoryAnswer({ question, answer }),
									first: FirstStoryAnswer,
								}),
							),
							h.div.class(styles.storyActions).children(
								h.button
									.class(kit.button)
									.attr('type', 'button')
									.on('click', ComposerMessage.CancelledCreate())
									.children(m.backToForm()),
								h.button
									.class(kit.button)
									.attr('type', 'button')
									.on('click', ComposerMessage.AnsweredStory({ skipped: true }))
									.children(m.skipQuestions()),
								h.button.class(kit.primary).attr('type', 'submit').children(m.makeOutline()),
							),
						),
			ModeTabs(h, {
				key: 'mode',
				props: { value: model.mode, tabs: modes.map(({ value }) => ({ value })) },
				onEmit: { Selected: ({ value }) => ComposerMessage.PickedMode({ mode: value }) },
				view: (parts) =>
					// The form stays as it is under the questions (#884).
					parts.root(h.div.class(styles.modes).attrs(step === null ? {} : { hidden: '' })).children(
						parts.list(h.div.class(styles.modeList).attr('aria-label', m.composerMode())).children(
							// Named by what it shows: the kind, and from the breakpoint its hint (WCAG 2.5.3).
							modes.map(({ value, label, hint }) =>
								parts
									.tab({ element: h.button.class(styles.mode), value })
									.children(
										h.span.children(label()),
										hint ? [' ', h.span.class(styles.modeHint).children(hint())] : null,
									),
							),
						),
						parts
							.panel({ element: h.div.class(styles.modePanel), value: model.mode })
							// A kids comic has its own short form (docs/v2/ux-proposal.md, "Kids mode"). It
							// stays mounted, hidden, under the other kinds, so what the child typed is kept
							// when switching kind (#792).
							?.children(
								model.mode === 'kids' ? null : form(initial),
								h.div
									.class(styles.kidsForm)
									.attrs(model.mode === 'kids' ? {} : { hidden: '' })
									.children(KidsComposer(h, { key: 'kids' })),
							),
					),
			}),
		]);
	},
});

export const Composer = ComposerNoDeps.pipe(
	Component.provide(
		Layer.mergeAll(
			CreateComic.layer,
			AskStoryQuestions.layer,
			OutlineStory.layer,
			CheckStory.layer,
			RestoreText.layer,
			CreateWrittenComic.layer,
			GenerateStyle.layer,
			SaveStyle.layer,
			DeleteStyle.layer,
			ListSavedStyles.layer,
			GetSettingsStatus.layer,
		),
	),
);
