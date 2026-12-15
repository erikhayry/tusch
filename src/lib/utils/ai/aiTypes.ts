import {
	CharachterPositionsSchema,
	CharacterDescriptionSchema,
	CharacterSchema,
	ComicSchema,
	PanelSchema,
} from '#lib/types/index.ts';
import z from 'zod';
import { ImageSizeSchema } from './utils/settings';

// The AI always gives a panel its place and time. A panel the user wrote may lack them (REQ-524),
// but OpenAI's strict structured outputs reject optional fields, so the AI's schema keeps them required.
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
}).required({ place: true, season: true, timeOfDay: true, year: true });

// The model only describes characters; images come from later requests. A character
// image's optional `previous` field is rejected by OpenAI's strict structured outputs (#349).
export const InitialComicSchema = z.object({
	style: ComicSchema.shape.style,
	title: ComicSchema.shape.title,
	// The AI always describes a character; `look` is only for characters the user wrote (REQ-494).
	characters: z.array(
		CharacterSchema.omit({ images: true, look: true }).extend({
			description: CharacterDescriptionSchema,
		}),
	),
	panels: z.array(INITAL_PANEL_SCHEMA),
});
export type InitialComic = z.infer<typeof InitialComicSchema>;

// `description` is nullable, not optional: OpenAI's strict structured outputs need every key. It is
// filled only when the user's instruction changes that character's look (REQ-412-2).
export const CreateImageSchema = z.object({
	alt: z.string(),
	width: z.number(),
	height: z.number(),
	characters: z.array(
		CharachterPositionsSchema.extend({
			description: CharacterDescriptionSchema.nullable().describe(
				"The character's full updated description when the USER INSTRUCTION changes their look; otherwise null",
			),
		}),
	),
});
export type CreateImage = z.infer<typeof CreateImageSchema>;

export const CreatedImageSchema = CreateImageSchema.merge(z.object({ src: z.string() }));
export type CreatedImage = z.infer<typeof CreatedImageSchema>;

export const CreatePanelSchema = INITAL_PANEL_SCHEMA;
export type CreatePanel = z.infer<typeof CreatePanelSchema>;

/** One character's head and full-body boxes, in the pixels of the panel image. */
export const CharacterBoxesSchema = CharachterPositionsSchema.omit({ id: true });
export type CharacterBoxes = z.infer<typeof CharacterBoxesSchema>;

export const SchemaName = z.enum([
	'initComic',
	'createImage',
	'createPanel',
	'fixCharacterCrop',
	'styleDescription',
]);
export type SchemaName = z.infer<typeof SchemaName>;

export const AiTextRequestSchema = z.object({
	messages: z.array(z.string()),
	schemaName: z.enum([
		SchemaName.enum.initComic,
		SchemaName.enum.createPanel,
		SchemaName.enum.fixCharacterCrop,
		SchemaName.enum.styleDescription,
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

/** A custom style's description and short name the model writes from the user's words (REQ-602-1, REQ-604-1). Checked for their lengths by the service. */
export const StyleDescriptionSchema = z.object({ name: z.string(), description: z.string() });
export type StyleDescription = z.infer<typeof StyleDescriptionSchema>;

export const SCHEMA: Record<SchemaName, z.ZodType> = {
	initComic: InitialComicSchema,
	createImage: CreateImageSchema,
	createPanel: CreatePanelSchema,
	fixCharacterCrop: CharacterBoxesSchema,
	styleDescription: StyleDescriptionSchema,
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
