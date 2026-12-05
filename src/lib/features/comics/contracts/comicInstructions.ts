import { COMIC_INSTRUCTIONS_MAX_LENGTH } from '#lib/types/index.ts';
import z from 'zod';

/** The form field and prompt value for a comic's own instructions (REQ-372-3). */
export const COMIC_INSTRUCTIONS_VALUE_KEY = 'comicInstructions' as const;

/** Optional on every generation: a comic without instructions sends no such value. */
export const OptionalComicInstructionsSchema = z.optional(
	z.string().max(COMIC_INSTRUCTIONS_MAX_LENGTH),
);
