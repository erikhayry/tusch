import { ComicSchema } from '#lib/types/index.ts';
import { z } from 'zod';

export const ComicCardPropsSchema = z.object({
	comic: ComicSchema,
	/** The first grid covers load eagerly; the rest lazily (REQ-039, REQ-235-3). */
	eager: z.boolean(),
	/** The id of the library's heading, where focus goes when the last comic is deleted. */
	listId: z.string(),
});
export type ComicCardProps = z.infer<typeof ComicCardPropsSchema>;
