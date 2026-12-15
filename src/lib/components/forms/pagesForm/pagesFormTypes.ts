import { PageLayoutEnum } from '#lib/types/index.ts';
import { z } from 'zod';

/** A panel as the Pages card names it: its id, which its link ends with, and its number in the comic. */
const PagePanelSchema = z.object({
	id: z.string(),
	number: z.number().int(),
});

export const PagesFormPropsSchema = z.object({
	comicId: z.string(),
	pages: z.array(
		z.object({
			number: z.number().int(),
			layout: PageLayoutEnum,
			/** One per cell of the layout, in order: the panel in it, or null for an empty cell. */
			slots: z.array(PagePanelSchema.nullable()),
			/** The panels on the side of the page, which are not read. */
			side: z.array(PagePanelSchema),
		}),
	),
});

export type PagesFormProps = z.infer<typeof PagesFormPropsSchema>;
