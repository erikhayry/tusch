// A panel's image, in the variants the comic's format asks for (REQ-103-2).
import { Schema } from 'effect';
import {
	CharacterDescriptionSchema,
	ComicStyleSchema,
	CUSTOM_STYLE_MAX_LENGTH,
	ImageFormatSchema,
	ImageVariantSchema,
	PanelSchema,
	ResponsivePanelImageSchema,
	Uuid,
} from '#lib/types/comic.ts';
import {
	CharacterPromptSchema,
	DataUrlSchema,
	GlobalInstructionsSchema,
	OptionalComicInstructionsSchema,
} from '../../comics/contracts/prompts';

export const PanelImagePromptSchema = PanelSchema.mapFields((fields) => ({
	id: fields.id,
	visualDescription: fields.visualDescription,
	captions: fields.captions,
	dialogue: fields.dialogue,
	place: fields.place,
	year: fields.year,
	season: fields.season,
	timeOfDay: fields.timeOfDay,
}));

/** One per character; bounds the request body, which Vercel caps at about 4.5 MB. */
const MAX_CHARACTER_REFERENCES = 10;

/** Most photos one panel image takes; each is uploaded ahead of the request (REQ-551-1). */
export const PANEL_PHOTO_MAX = 4;

/**
 * The full-body crop the user chose for a character. The name travels with it, so the
 * prompt can say whose look the image shows (REQ-412-1).
 */
export const CharacterReferenceSchema = Schema.Struct({
	characterId: Schema.String,
	characterName: Schema.String,
	image: DataUrlSchema,
});

export const CreatePanelImageInputSchema = Schema.Struct({
	panel: PanelImagePromptSchema,
	comicId: Schema.String,
	style: ComicStyleSchema,
	/** Only a `custom` style sends one: it replaces the preset rules (REQ-97-3). */
	customStyle: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(CUSTOM_STYLE_MAX_LENGTH))),
	comicInstructions: OptionalComicInstructionsSchema,
	characters: Schema.Array(CharacterPromptSchema),
	instructions: Schema.String,
	globalInstructions: GlobalInstructionsSchema,
	image: Schema.optionalKey(Schema.String),
	includeImage: Schema.optionalKey(Schema.Boolean),
	/** Left out by API callers, which send no references (REQ-100-2). */
	characterReferences: Schema.optionalKey(
		Schema.Array(CharacterReferenceSchema).check(Schema.isMaxLength(MAX_CHARACTER_REFERENCES)),
	),
	/** A photo or drawing attached for this request only, never stored (REQ-354). Scripts send it. */
	photoImage: Schema.optionalKey(DataUrlSchema),
	/** Photos the app uploaded ahead of this request, by file id, never stored (REQ-551). */
	photoIds: Schema.optionalKey(
		Schema.Array(Schema.String).check(Schema.isMaxLength(PANEL_PHOTO_MAX)),
	),
	/** Both when left out, as API callers always got (REQ-103-2). */
	imageFormat: Schema.optionalKey(ImageFormatSchema),
	/** The variant the image already has, when this request makes the other (REQ-279-1). */
	existingImage: Schema.optionalKey(DataUrlSchema),
	/** Set for a kids comic: the prompt gets the kid-safe rule (#756). */
	kids: Schema.optionalKey(Schema.Literal(true)),
});
export type CreatePanelImageInput = typeof CreatePanelImageInputSchema.Type;

/** A character whose look the request's instruction changed (REQ-412-2). */
const CharacterLookSchema = Schema.Struct({ id: Uuid, description: CharacterDescriptionSchema });

export const CreatePanelImageResultSchema = Schema.Struct({
	panelId: Uuid,
	comicId: Schema.String,
	image: ResponsivePanelImageSchema,
	/** Set when one variant couldn't be made and the other was saved (REQ-103-3). */
	failedVariant: Schema.optionalKey(ImageVariantSchema),
	/** Empty when nothing changed a look (REQ-412-2). */
	characterLooks: Schema.Array(CharacterLookSchema),
});
