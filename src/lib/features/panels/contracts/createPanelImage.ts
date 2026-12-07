import { readCheckbox, readJsonField, readString } from '#lib/forms/form-data.ts';
import { CharacterLookSchema } from '#lib/features/comics/contracts/characterLook.ts';
import {
	COMIC_INSTRUCTIONS_VALUE_KEY,
	OptionalComicInstructionsSchema,
} from '#lib/features/comics/contracts/comicInstructions.ts';
import {
	GLOBAL_INSTRUCTIONS_VALUE_KEY,
	GlobalInstructionsSchema,
	decodeGlobalInstructions,
} from '#lib/features/settings/contracts/globalInstructions.ts';
import type { Character } from '#lib/types/index.ts';
import {
	ComicStyleEnum,
	PanelSchema,
	ResponsivePanelImageSchema,
	type ImageFormat,
	type Panel,
} from '#lib/types/index.ts';
import { OpenAiOutputSchema } from '#lib/utils/ai/aiTypes.ts';
import {
	IMAGE_FORMAT_VALUE_KEY,
	IMAGE_VALUE_KEY,
	INCLUDE_IMAGE_VALUE_KEY,
	INSTRUCTIONS_VALUE_KEY,
} from '#lib/utils/db/dbTypes.ts';
import { CUSTOM_STYLE_MAX_LENGTH, ImageFormatEnum, ImageVariantEnum } from '#lib/types/index.ts';
import z from 'zod';
import { CharacterPromptSchema, toCharacterPrompt } from '../../comics/contracts/prompts';

export const CREATE_PANEL_IMAGE_ACTION = 'create-panel-image' as const;

export const PanelImagePromptSchema = PanelSchema.pick({
	id: true,
	visualDescription: true,
	captions: true,
	dialogue: true,
	place: true,
	year: true,
	season: true,
	timeOfDay: true,
});
export type PanelImagePrompt = z.infer<typeof PanelImagePromptSchema>;

export function toPanelImagePrompt(panel: Panel): PanelImagePrompt {
	const { id, visualDescription, captions, dialogue, place, year, season, timeOfDay } = panel;
	return { id, visualDescription, captions, dialogue, place, year, season, timeOfDay };
}

/** Field holding the JSON list of chosen character references, one per character. */
export const CHARACTER_REFERENCES_KEY = 'characterReferences' as const;

/**
 * The full-body crop the user chose for a character, as a data URL. The name travels with it,
 * so the prompt can say whose look the image is (REQ-412-1).
 */
const CharacterReferenceSchema = z.object({
	characterId: z.string(),
	characterName: z.string(),
	image: z.string().startsWith('data:image/'),
});
export type CharacterReference = z.infer<typeof CharacterReferenceSchema>;

/** One per character; bounds the request body, which Vercel caps at about 4.5 MB. */
const MAX_CHARACTER_REFERENCES = 10;

/**
 * The photo or drawing the user attached for this one request (REQ-354). The browser
 * scales it down first; it is never stored, only sent as a reference.
 */
export const PHOTO_IMAGE_KEY = 'photoImage' as const;

/** The types the photo input accepts; the browser checks them before anything is sent. */
export const PhotoTypeSchema = z.enum(['image/png', 'image/jpeg', 'image/webp']);

/**
 * The variant a panel image already has, as a data URL, when the request makes the
 * missing other variant (REQ-279-1). The new image is drawn from it, like the landscape
 * one is drawn from the portrait one.
 */
export const EXISTING_IMAGE_VALUE_KEY = 'existingImage' as const;

export const CreatePanelImageValuesSchema = z.object({
	panel: PanelImagePromptSchema,
	comicId: z.string(),
	style: ComicStyleEnum,
	/** Only a `custom` style sends one: the description that replaces the preset rules (REQ-97-3). */
	customStyle: z.optional(z.string().max(CUSTOM_STYLE_MAX_LENGTH)),
	/** The comic's own instructions, sent only when it has some (REQ-372-3). */
	[COMIC_INSTRUCTIONS_VALUE_KEY]: OptionalComicInstructionsSchema,
	characters: z.array(CharacterPromptSchema),
	[INSTRUCTIONS_VALUE_KEY]: z.string(),
	[GLOBAL_INSTRUCTIONS_VALUE_KEY]: GlobalInstructionsSchema,
	[IMAGE_VALUE_KEY]: z.string().optional(),
	[INCLUDE_IMAGE_VALUE_KEY]: z.boolean().optional(),
	/** Optional for API callers, which send no references (REQ-100-2). */
	[CHARACTER_REFERENCES_KEY]: z
		.array(CharacterReferenceSchema)
		.max(MAX_CHARACTER_REFERENCES)
		.default([]),
	[PHOTO_IMAGE_KEY]: z.string().startsWith('data:image/').optional(),
	/** Optional for API callers, which get both variants as before (REQ-103-2). */
	[IMAGE_FORMAT_VALUE_KEY]: ImageFormatEnum.optional(),
	[EXISTING_IMAGE_VALUE_KEY]: z.string().startsWith('data:image/').optional(),
});
export type CreatePanelImageValues = z.output<typeof CreatePanelImageValuesSchema>;

export function toCreatePanelImageValues(
	comicId: string,
	panel: Panel,
	characters: Character[],
	style: CreatePanelImageValues['style'],
	imageFormat: ImageFormat = ImageFormatEnum.enum.both,
	customStyle?: string,
	comicInstructions?: string,
): Pick<
	CreatePanelImageValues,
	'comicId' | 'panel' | 'characters' | 'style' | 'customStyle' | 'comicInstructions' | 'imageFormat'
> {
	return {
		comicId,
		panel: toPanelImagePrompt(panel),
		characters: characters.map(toCharacterPrompt),
		style,
		// Left out, not empty, for a preset: the form then doesn't send a description at all.
		...(customStyle === undefined ? {} : { customStyle }),
		...(comicInstructions === undefined
			? {}
			: { [COMIC_INSTRUCTIONS_VALUE_KEY]: comicInstructions }),
		[IMAGE_FORMAT_VALUE_KEY]: imageFormat,
	};
}

export const CreatePanelImageResultSchema = z.object({
	panelId: z.string(),
	comicId: z.string(),
	image: ResponsivePanelImageSchema,
	/** Set when one variant couldn't be made and the other was saved (REQ-103-3). */
	failedVariant: ImageVariantEnum.optional(),
	/** Characters whose description the instruction changed; empty when nothing changed (REQ-412-2). */
	characterLooks: z.array(CharacterLookSchema),
	output: OpenAiOutputSchema.shape.output,
});
export type CreatePanelImageResult = z.infer<typeof CreatePanelImageResultSchema>;

export function decodeCreatePanelImageValues(formData: FormData) {
	return {
		panel: readJsonField(formData, 'panel'),
		comicId: readString(formData, 'comicId'),
		style: readString(formData, 'style'),
		customStyle: readString(formData, 'customStyle'),
		[COMIC_INSTRUCTIONS_VALUE_KEY]: readString(formData, COMIC_INSTRUCTIONS_VALUE_KEY),
		characters: readJsonField(formData, 'characters'),
		[INSTRUCTIONS_VALUE_KEY]: readString(formData, INSTRUCTIONS_VALUE_KEY),
		[GLOBAL_INSTRUCTIONS_VALUE_KEY]: decodeGlobalInstructions(formData),
		[IMAGE_VALUE_KEY]: readString(formData, IMAGE_VALUE_KEY),
		[INCLUDE_IMAGE_VALUE_KEY]: readCheckbox(formData, INCLUDE_IMAGE_VALUE_KEY),
		[CHARACTER_REFERENCES_KEY]: readJsonField(formData, CHARACTER_REFERENCES_KEY),
		[PHOTO_IMAGE_KEY]: readString(formData, PHOTO_IMAGE_KEY),
		[IMAGE_FORMAT_VALUE_KEY]: readString(formData, IMAGE_FORMAT_VALUE_KEY),
		[EXISTING_IMAGE_VALUE_KEY]: readString(formData, EXISTING_IMAGE_VALUE_KEY),
	};
}
