// Making a comic: from a source URL or a story, in a style (REQ-71-1).
import { Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';
import {
	COMIC_INSTRUCTIONS_MAX_LENGTH,
	ComicSchema,
	ComicStyleSchema,
	CUSTOM_STYLE_MAX_LENGTH,
	ImageFormatSchema,
} from '#lib/types/comic.ts';
import { CharacterPromptSchema, GlobalInstructionsSchema, PanelPromptSchema } from './prompts';
import { StoryOutlineSchema } from './story-outline';
import { StoryAnswersSchema } from './story-questions';

export const STORY_MIN_LENGTH = 20;
export const STORY_MAX_LENGTH = 10_000;
export const CUSTOM_STYLE_MIN_LENGTH = 10;
const PANEL_COUNT_MIN = 1;
const PANEL_COUNT_MAX = 100;

/** A quick strip keeps no more than this many panels, whatever the model returns. */
export const STRIP_PANEL_MAX = 4;

/**
 * A comic made from an earlier one: its characters always carry over, its panels
 * only when the story continues, and only then may the new comic have no URL or story.
 */
export const StoryKindSchema = Schema.Literals(['continue', 'new']);
export type StoryKind = typeof StoryKindSchema.Type;

/** A custom style's description, trimmed before the length check (REQ-97-2, REQ-343-1). */
export const CustomStyleSchema = Schema.Trim.check(
	Schema.isMinLength(CUSTOM_STYLE_MIN_LENGTH, { message: m.customStyleTooShort() }),
	Schema.isMaxLength(CUSTOM_STYLE_MAX_LENGTH, { message: m.customStyleTooLong() }),
);

const storyTooLong = () =>
	m.createComicStoryTooLong({ max: new Intl.NumberFormat(getLocale()).format(STORY_MAX_LENGTH) });

export const CreateComicInputSchema = Schema.Struct({
	url: Schema.optionalKey(
		Schema.String.check(
			Schema.makeFilter((value) => URL.canParse(value), { message: m.createComicUrlInvalid() }),
		),
	),
	story: Schema.optionalKey(
		Schema.String.check(
			Schema.isMinLength(STORY_MIN_LENGTH, {
				message: m.createComicStoryTooShort({ min: STORY_MIN_LENGTH }),
			}),
			Schema.isMaxLength(STORY_MAX_LENGTH, { message: storyTooLong() }),
		),
	),
	style: ComicStyleSchema,
	customStyle: Schema.optionalKey(Schema.Trim),
	comicInstructions: Schema.optionalKey(
		Schema.Trim.check(
			Schema.isMaxLength(COMIC_INSTRUCTIONS_MAX_LENGTH, {
				message: m.createComicInstructionsTooLong({ max: COMIC_INSTRUCTIONS_MAX_LENGTH }),
			}),
		),
	),
	/** Left out to let the AI pick the count (REQ-506-1). */
	panelCount: Schema.optionalKey(
		Schema.Int.check(
			Schema.isBetween(
				{ minimum: PANEL_COUNT_MIN, maximum: PANEL_COUNT_MAX },
				{ message: m.createComicPanelCountError() },
			),
		),
	),
	/** The cover variants to make and the comic keeps (REQ-416-1); portrait when left out. */
	imageFormat: Schema.optionalKey(ImageFormatSchema),
	globalInstructions: GlobalInstructionsSchema,
	storyKind: Schema.optionalKey(StoryKindSchema),
	/** A quick strip: the layout decides the panel count, and it has no cover. */
	layout: Schema.optionalKey(Schema.Literal('strip')),
	previousCharacters: Schema.optionalKey(Schema.Array(CharacterPromptSchema)),
	previousPanels: Schema.optionalKey(Schema.Array(PanelPromptSchema)),
	/**
	 * A long comic's first part (#1074): only its first panels are written, and the later parts
	 * are asked for one by one (`more-panels.ts`). Left out, the whole comic is written at once.
	 */
	inParts: Schema.optionalKey(Schema.Literal(true)),
	/** What the user answered when the AI asked about the story first (#884). */
	answers: Schema.optionalKey(StoryAnswersSchema),
	/** The outline the comic is written from: its pages and their panel counts (#885). */
	outline: Schema.optionalKey(StoryOutlineSchema),
}).check(
	Schema.makeFilter((input) =>
		input.url !== undefined || input.story !== undefined || input.storyKind === 'continue'
			? undefined
			: { path: ['url'], issue: m.createComicSourceHint() },
	),
	Schema.makeFilter((input) => {
		if (input.style !== 'custom') {
			return undefined;
		}
		const described = Schema.decodeUnknownOption(CustomStyleSchema)(input.customStyle ?? '');
		return described._tag === 'Some'
			? undefined
			: {
					path: ['customStyle'],
					issue:
						(input.customStyle ?? '').trim().length < CUSTOM_STYLE_MIN_LENGTH
							? m.customStyleTooShort()
							: m.customStyleTooLong(),
				};
	}),
);
export type CreateComicInput = typeof CreateComicInputSchema.Type;

export const CreateComicResultSchema = Schema.Struct({
	/** With no cover: the user draws it when they want one (REQ-1075-1). */
	comic: ComicSchema,
});
