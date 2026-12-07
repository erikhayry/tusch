import { CharacterDescriptionSchema } from '#lib/types/index.ts';
import z from 'zod';

/**
 * A character's description as a panel image changed it (REQ-412-2). Saved with the image,
 * so later panel images describe the character the way the user changed them.
 */
export const CharacterLookSchema = z.object({
	id: z.string(),
	description: CharacterDescriptionSchema,
});
export type CharacterLook = z.infer<typeof CharacterLookSchema>;
