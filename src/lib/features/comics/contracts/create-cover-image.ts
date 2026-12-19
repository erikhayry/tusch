// A comic's cover image, in the variants its format asks for (REQ-006, REQ-416-2).
import { Schema, Struct } from 'effect';
import {
	type Comic,
	ComicStyleSchema,
	CUSTOM_STYLE_MAX_LENGTH,
	ImageFormatSchema,
	ImageVariantSchema,
	ResponsivePanelImageSchema,
	Uuid,
} from '#lib/types/comic.ts';
import {
	CharacterPromptSchema,
	DataUrlSchema,
	GlobalInstructionsSchema,
	OptionalComicInstructionsSchema,
	PanelPromptSchema,
} from './prompts';

export const CoverPromptSchema = Schema.Struct({
	id: Uuid,
	style: ComicStyleSchema,
	characters: Schema.Array(CharacterPromptSchema),
	panels: Schema.Array(PanelPromptSchema),
});
export type CoverPrompt = typeof CoverPromptSchema.Type;

/** What a cover request needs to know about a comic: its look, not its images. */
export const toCoverPrompt = (comic: Comic): CoverPrompt => ({
	id: comic.id,
	style: comic.style,
	characters: comic.characters.map((character) => Struct.omit(character, ['images'])),
	panels: comic.panels.map((panel) => ({
		...Struct.omit(panel, ['image', 'imageCropIds', 'previousImage']),
		hasImage: panel.image !== undefined,
	})),
});

export const CreateCoverImageInputSchema = Schema.Struct({
	comic: CoverPromptSchema,
	instructions: Schema.String,
	globalInstructions: GlobalInstructionsSchema,
	/** Its own field: the description must reach the prompt as typed (REQ-97-3). */
	customStyle: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(CUSTOM_STYLE_MAX_LENGTH))),
	comicInstructions: OptionalComicInstructionsSchema,
	/** The current cover, sent when the user asks to draw from it. */
	image: Schema.optionalKey(Schema.String),
	includeImage: Schema.optionalKey(Schema.Boolean),
	/** The variants to make (REQ-011); both when left out, as API callers always got. */
	imageFormat: Schema.optionalKey(ImageFormatSchema),
	/** The variant the cover already has, when this request makes the other (REQ-280-1). */
	existingImage: Schema.optionalKey(DataUrlSchema),
	/** Set for a kids comic: the prompt gets the kid-safe rule (#756). */
	kids: Schema.optionalKey(Schema.Literal(true)),
});
export type CreateCoverImageInput = typeof CreateCoverImageInputSchema.Type;

export const CreateCoverImageResultSchema = Schema.Struct({
	comicId: Uuid,
	image: ResponsivePanelImageSchema,
	/** Set when one variant couldn't be made and the other was saved (REQ-011). */
	failedVariant: Schema.optionalKey(ImageVariantSchema),
});
