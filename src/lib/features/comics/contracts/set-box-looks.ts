// Choosing the looks of a comic's captions and speech bubbles in Comic details (REQ-498-4,
// REQ-540). Local only: no request.
import { Schema } from 'effect';
import { BoxLooksSchema, HexColourSchema } from '#lib/types/comic.ts';

export const SetBoxLooksInputSchema = Schema.Struct({
	comicId: Schema.String,
	boxLooks: BoxLooksSchema,
});

/** Typed or picked, a colour code is kept as upper-case `#RRGGBB`. */
export const normaliseColourCode = (value: string) => value.trim().toUpperCase();

/** Whether `value` is a colour code the looks accept (REQ-540-6). */
export const isColourCode = (value: string) =>
	Schema.is(HexColourSchema)(normaliseColourCode(value));
