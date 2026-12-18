// Changing a comic's image format in Comic details (REQ-103-1). Local only: no request.
import { Schema } from 'effect';
import { ImageFormatSchema } from '#lib/types/comic.ts';

export const SetImageFormatInputSchema = Schema.Struct({
	comicId: Schema.String,
	imageFormat: ImageFormatSchema,
});
