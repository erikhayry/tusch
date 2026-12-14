import { ComicSchema } from '#lib/types/index.ts';
import { z } from 'zod';

export const ComicCardPropsSchema = z.object({
	comic: ComicSchema,
	/** The first grid covers load eagerly; the rest lazily (REQ-039, REQ-235-3). */
	eager: z.boolean(),
});
export type ComicCardProps = z.infer<typeof ComicCardPropsSchema>;
