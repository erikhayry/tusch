// New comic's Model and its definition, which its handlers and the parts of its view are written with.
import { Schema } from 'effect';
import { Html } from 'effect/ui/html';
import {
	CreateComicInputSchema,
	StoryKindSchema,
} from '#lib/features/comics/contracts/create-comic.ts';
import { StoryQuestionsResultSchema } from '#lib/features/comics/contracts/story-questions.ts';
import { ListSavedStyles } from '#lib/features/comics/client/saved-style-store.ts';
import { GenerationFailureReasonSchema } from '#lib/features/comics/client/generation-failure.ts';
import { GetSettingsStatus } from '#lib/features/settings/client/settings-api.ts';
import { AppRoute } from '#lib/routes.ts';
import {
	type Comic,
	ComicSchema,
	ComicStyleSchema,
	ComicModeSchema,
	PresetStyleSchema,
} from '#lib/types/comic.ts';
import { OutlineRowSchema } from '../outline';
import { PreferencesNoDeps } from '../../preferences/preferences';
import { ComposerModeSchema, FieldErrorsSchema, NO_ERRORS } from '../composer-input';
import { NeededByAiSchema } from '../../settings/ai-setup';
import {
	ComposerEvents,
	ComposerMessage,
	type StoryCheckItem,
	StoryCheckItemSchema,
} from './messages';

/** The Custom card's value; a saved style's value is its id, a UUID (REQ-604-1). */
export const CUSTOM = 'custom';

const FailureSchema = Schema.Struct({
	reason: GenerationFailureReasonSchema,
	details: Schema.NullOr(Schema.String),
});

export const ComposerModel = Schema.Struct({
	/** From 48em, where the first field is in view as it opens (#1006); null until it is known. */
	wide: Schema.NullOr(Schema.Boolean),
	mode: ComposerModeSchema,
	source: Schema.String,
	style: ComicStyleSchema,
	/** The saved style chosen, by id; the style is then `custom`, with its description (REQ-604-3). */
	savedStyle: Schema.NullOr(Schema.String),
	/** The Custom card's description: typed, or generated and then maybe edited. */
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
	/** A saved style's storage failed: saving or deleting it. */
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
	/** Models are asked for from the style card's failure, so focus goes back there (#1056). */
	setupFromStyle: Schema.Boolean,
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
	/** A long comic being written part by part (#1074), kept after a failure to go on from. */
	long: Schema.NullOr(
		Schema.Struct({
			input: CreateComicInputSchema,
			/** The comic it is the next episode of, which every part is written after (#1129). */
			episodeOf: Schema.NullOr(Schema.String),
			/** The parts so far; none before the first is written. */
			written: Schema.NullOr(ComicSchema),
			/** The part that is written now, or that failed, counted from 0. */
			part: Schema.Number,
		}),
	),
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
export type ComposerModel = typeof ComposerModel.Type;

export const withState = (
	items: ReadonlyArray<StoryCheckItem>,
	id: number,
	state: StoryCheckItem['state'],
) => items.map((item) => (item.id === id ? { ...item, state } : item));

/** Which of the AI's steps shows in the form's place, if any (#884, #885, #886). */
export const stepOf = (model: ComposerModel): 'questions' | 'outline' | 'check' | null => {
	if (model.running) {
		return null;
	}
	if (model.check !== null) {
		return 'check';
	}
	if (model.onOutline && model.outline !== null) {
		return 'outline';
	}
	return model.story === null ? null : 'questions';
};

/**
 * Whether the user makes this comic by hand: Write it yourself, and a new episode while AI is
 * switched off (#1028), which keeps the earlier comic's characters.
 */
export const byHand = (mode: ComposerModel['mode'], ai: boolean) =>
	mode === 'written' || (mode === 'episode' && !ai);

/** The earlier comic a request names, when this is its next episode. */
export const episodeArgs = ({ episodeOf }: { readonly episodeOf: Comic | null }) =>
	episodeOf === null ? {} : { episodeOf: episodeOf.id };

/** A field's error, cleared once the user changes the field (REQ-201-3). */
export const clearError = (model: ComposerModel, field: keyof typeof NO_ERRORS) => ({
	...model.errors,
	[field]: NO_ERRORS[field],
});

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const ComposerDef = Html.component({
	name: 'Composer',
	props: Schema.Struct({
		title: Schema.String,
		/** The mode it opens in: `/new?mode=strip` opens Quick strip. */
		mode: ComposerModeSchema,
		/** The comic whose next episode this is, with its characters. */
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
});
