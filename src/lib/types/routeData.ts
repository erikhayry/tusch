import {
	CharacterSchema,
	ComicSchema,
	ComicStyleEnum,
	IMAGE_MODEL_KEY,
	ModelSchema,
	PanelSchema,
	TEXT_MODEL_KEY,
} from '#lib/types/index.ts';
import { z } from 'zod';

/** Server load data for `/`: whether a key is stored, never the key itself (REQ-029). */
export const ComicsServerDataSchema = z.object({
	hasKey: z.boolean(),
});

/** Comics made from each other (REQ-533): two or more, in the order they were made. */
export const LibraryGroupSchema = z.object({
	comics: z.array(ComicSchema).min(2),
});
export type LibraryGroup = z.infer<typeof LibraryGroupSchema>;

export const ComicsPageDataSchema = ComicsServerDataSchema.extend({
	comics: z.array(ComicSchema),
	groups: z.array(LibraryGroupSchema),
	/** The comics that aren't in a group, in the order they were made. */
	singles: z.array(ComicSchema),
	/** No key and only bundled examples: the start page greets the visitor (REQ-234-1). */
	showWelcome: z.boolean(),
});

export const ComicPageDataSchema = z.object({
	comic: ComicSchema,
});

/** `/comic/create?from=<id>`: the earlier comic a new one keeps the characters of (REQ-499). */
export const CreatePageDataSchema = z.object({
	/** Left out when the id is missing or unknown: the page then opens the plain form. */
	source: ComicSchema.optional(),
});

export const PanelPageDataSchema = z.object({
	panel: PanelSchema,
	panels: z.array(PanelSchema),
	totalNumberOfPanels: z.number().int().nonnegative(),
	index: z.number().int().nonnegative(),
	number: z.number().int().positive(),
	comicId: ComicSchema.shape.id,
	/** The header breadcrumb names the comic; the panel itself has no title of its own. */
	comicTitle: ComicSchema.shape.title,
	style: ComicStyleEnum,
	customStyle: ComicSchema.shape.customStyle,
	comicInstructions: ComicSchema.shape.instructions,
	characters: z.array(CharacterSchema),
});

export const SettingsPageDataSchema = z.object({
	[TEXT_MODEL_KEY]: z.array(ModelSchema),
	[IMAGE_MODEL_KEY]: z.array(ModelSchema),
});

export const AiModelsResponseSchema = z.object({
	data: z.array(z.object({ id: ModelSchema })),
});

export const ComicRouteParamsSchema = z.object({
	id: ComicSchema.shape.id,
});

export const PanelRouteParamsSchema = ComicRouteParamsSchema.extend({
	panel: PanelSchema.shape.id,
});
