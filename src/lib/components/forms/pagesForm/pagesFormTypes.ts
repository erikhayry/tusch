import { ImageFormatEnum, PageLayoutEnum, PanelSchema } from '#lib/types/index.ts';
import { z } from 'zod';

/** A panel placed on a page: the panel and its number in the comic, from 0 (its index). */
const PlacedPanelSchema = z.object({
	panel: PanelSchema,
	index: z.number().int(),
});

export const PagesFormPropsSchema = z.object({
	comicId: z.string(),
	/** The comic's image format: the layouts it offers each page (REQ-595-1). */
	imageFormat: ImageFormatEnum,
	pages: z.array(
		z.object({
			number: z.number().int(),
			layout: PageLayoutEnum,
			/** One per cell of the layout, in order: the panel in it, or null for an empty cell. */
			slots: z.array(PlacedPanelSchema.nullable()),
			/** The panels on the side of the page, which are not read: their row says so (REQ-593-5). */
			side: z.array(PlacedPanelSchema),
		}),
	),
});

export type PagesFormProps = z.infer<typeof PagesFormPropsSchema>;
