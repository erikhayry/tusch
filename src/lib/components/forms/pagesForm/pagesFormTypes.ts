import { PageLayoutEnum } from '#lib/types/index.ts';
import { z } from 'zod';

export const PagesFormPropsSchema = z.object({
	comicId: z.string(),
	pages: z.array(
		z.object({
			number: z.number().int(),
			layout: PageLayoutEnum,
			/** The panels the page holds, by their numbers in the comic (1-based). */
			panelNumbers: z.array(z.number().int()),
		}),
	),
});

export type PagesFormProps = z.infer<typeof PagesFormPropsSchema>;
