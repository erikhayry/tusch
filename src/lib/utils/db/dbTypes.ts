import { ComicSchema, ConfigSchema, CropSchema } from '#lib/types/index.ts';
import z from 'zod';

export const STORAGE = {
	COMICS: 'comics_db',
	CONFIG: 'config_db',
	SAVED_STYLES: 'saved_styles_db',
} as const;

export const ComicEntriesSchema = z.array(z.tuple([z.string(), ComicSchema]));

export const DB_ITEM_TYPE = z.enum([
	'dialogue',
	'captions',
	'panels',
	'comics',
	'panelImage',
	'coverImage',
	'pages',
]);

export const CreateCharacterImageValueSchema = z.object({
	comicId: z.string(),
	characterId: z.string(),
	image: z.string(),
	crop: CropSchema,
});
export type CreateCharacterImageValue = z.infer<typeof CreateCharacterImageValueSchema>;

export const DeleteValuesSchema = z
	.object({
		comicId: z.string(),
		panelId: z.string(),
		index: z.number(),
		type: z.enum([DB_ITEM_TYPE.enum.captions, DB_ITEM_TYPE.enum.dialogue]),
	})
	.or(
		z.object({
			comicId: z.string(),
			panelId: z.string(),
			type: z.enum([DB_ITEM_TYPE.enum.panels]),
		}),
	)
	.or(
		z.object({
			comicId: z.string(),
			type: z.enum([DB_ITEM_TYPE.enum.comics]),
		}),
	)
	.or(
		z.object({
			comicId: z.string(),
			panelId: z.string(),
			type: z.enum([DB_ITEM_TYPE.enum.panelImage]),
		}),
	)
	.or(
		z.object({
			comicId: z.string(),
			type: z.enum([DB_ITEM_TYPE.enum.coverImage]),
		}),
	)
	.or(
		z.object({
			comicId: z.string(),
			/** The page's number, 1-based, as the user reads it (REQ-593-8). */
			pageNumber: z.number().int().positive(),
			type: z.enum([DB_ITEM_TYPE.enum.pages]),
		}),
	);
export type DeleteValues = z.infer<typeof DeleteValuesSchema>;

export const EditValuesSchema = z.object({
	comicId: z.string(),
	panelId: z.string(),
	index: z.number(),
	value: z.string(),
	type: z.enum([DB_ITEM_TYPE.enum.captions, DB_ITEM_TYPE.enum.dialogue]),
});
export type EditValues = z.infer<typeof EditValuesSchema>;

export const INSTRUCTIONS_VALUE_KEY = 'instructions';
export const INCLUDE_IMAGE_VALUE_KEY = 'includeImage';
export const IMAGE_VALUE_KEY = 'imageUrl';
/** The comic's image format, from the settings form and the panel image form (REQ-103-1). */
export const IMAGE_FORMAT_VALUE_KEY = 'imageFormat';

export const ConfigValuesSchema = ConfigSchema;

export const ConfigStateSchema = ConfigSchema.partial();
