import {
	CharachterPositionsSchema,
	CharacterSchema,
	ComicSchema,
	PanelSchema,
} from '#lib/types/index.ts';
import z from 'zod';
import { ImageSizeSchema } from './utils/settings';

const INITAL_PANEL_SCHEMA = PanelSchema.pick({
	editorialTitle: true,
	captions: true,
	dialogue: true,
	visualDescription: true,
	place: true,
	season: true,
	timeOfDay: true,
	year: true,
	id: true,
});

// The model only describes characters; images come from later requests. A character
// image's optional `previous` field is rejected by OpenAI's strict structured outputs (#349).
export const InitialComicSchema = z.object({
	style: ComicSchema.shape.style,
	title: ComicSchema.shape.title,
	characters: z.array(CharacterSchema.omit({ images: true })),
	panels: z.array(INITAL_PANEL_SCHEMA),
});
export type InitialComic = z.infer<typeof InitialComicSchema>;

export const CreateImageSchema = z.object({
	alt: z.string(),
	width: z.number(),
	height: z.number(),
	characters: z.array(CharachterPositionsSchema),
});
export type CreateImage = z.infer<typeof CreateImageSchema>;

export const CreatedImageSchema = CreateImageSchema.merge(z.object({ src: z.string() }));
export type CreatedImage = z.infer<typeof CreatedImageSchema>;

export const CreatePanelSchema = INITAL_PANEL_SCHEMA;
export type CreatePanel = z.infer<typeof CreatePanelSchema>;

/** One character's head and full-body boxes, in the pixels of the panel image. */
export const CharacterBoxesSchema = CharachterPositionsSchema.omit({ id: true });
export type CharacterBoxes = z.infer<typeof CharacterBoxesSchema>;

export const SchemaName = z.enum(['initComic', 'createImage', 'createPanel', 'fixCharacterCrop']);
export type SchemaName = z.infer<typeof SchemaName>;

export const AiTextRequestSchema = z.object({
	messages: z.array(z.string()),
	schemaName: z.enum([
		SchemaName.enum.initComic,
		SchemaName.enum.createPanel,
		SchemaName.enum.fixCharacterCrop,
	]),
	/** Images the text request reads (data URLs); empty or absent for a text-only request. */
	imageUrls: z.optional(z.array(z.string())),
});
export type AiTextRequest = z.infer<typeof AiTextRequestSchema>;

export const AiImageRequestSchema = z.object({
	messages: z.array(z.string()),
	schemaName: z.literal(SchemaName.enum.createImage),
	size: ImageSizeSchema,
	/** Reference images (data URLs) sent with the prompt; empty means a text-only request. */
	imageUrls: z.array(z.string()),
});
export type AiImageRequest = z.infer<typeof AiImageRequestSchema>;

export const SCHEMA: Record<SchemaName, z.ZodType> = {
	initComic: InitialComicSchema,
	createImage: CreateImageSchema,
	createPanel: CreatePanelSchema,
	fixCharacterCrop: CharacterBoxesSchema,
} as const;

export const OpenAiOutputSchema = z.object({
	output: z.array(
		z.object({
			type: z.string(),
			result: z.optional(z.string()),
			content: z
				.array(
					z.object({
						type: z.string(),
						text: z.string(),
					}),
				)
				.optional(),
		}),
	),
});

export type OpenAiOutput = z.infer<typeof OpenAiOutputSchema>;
