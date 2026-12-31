// What can happen in New comic.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { ComicSchema } from '#lib/types/comic.ts';
import { StoryOutlineResultSchema } from '#lib/features/comics/contracts/story-outline.ts';
import { StoryFixSchema } from '#lib/features/comics/client/check-story.ts';
import { TextStepSchema } from '#lib/features/comics/client/text-history.ts';
import { StoryQuestionsResultSchema } from '#lib/features/comics/contracts/story-questions.ts';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { ComposerModeSchema, type ComposerMode } from '../composer-input';
import { NeededByAiSchema } from '../../settings/ai-setup';

const TEXT_FIELDS = ['source', 'instructions'] as const;
export type ModeTab = {
	readonly value: ComposerMode;
	readonly label: () => string;
	readonly hint?: () => string;
};

/** One thing the story check found, and what became of it (#886). */
export const StoryCheckItemSchema = Schema.Struct({
	id: Schema.Number,
	...StoryFixSchema.fields,
	state: Schema.Literals(['open', 'fixing', 'fixed']),
});
export type StoryCheckItem = typeof StoryCheckItemSchema.Type;

/** What the composer tells the App. */
export const ComposerEvents = UiSchema.TaggedEnum({
	/** The comic opens with these fixes of its story made, for the editor's Undo (#886). */
	FixedStory: { comicId: Schema.String, steps: Schema.Array(TextStepSchema) },
});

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
	/** A key typed in a failure was saved with no models: that card goes, and they are asked for. */
	NeededModels: { card: Schema.Literals(['create', 'style']) },
	ClosedAiSetup: { step: NeededByAiSchema },
	ChangedWide: { wide: Schema.Boolean },
	/** `check`: the AI wrote it, so its story is checked before it opens (#886). */
	SucceededCreate: { comicId: Schema.String, check: Schema.Boolean },
	/** A part of a long comic is written: the comic so far (#1074). */
	WroteComicPart: { comic: ComicSchema },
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
