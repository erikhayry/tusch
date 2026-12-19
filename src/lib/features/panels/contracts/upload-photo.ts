// One photo attached to a panel image, stored at the AI provider ahead of the image request (REQ-551).
import { Schema } from 'effect';
import { DataUrlSchema } from '../../comics/contracts/prompts';

export const UploadPhotoInputSchema = Schema.Struct({
	/** The photo, scaled down in the browser, as a data URL. */
	photo: DataUrlSchema,
});
export type UploadPhotoInput = typeof UploadPhotoInputSchema.Type;

export const UploadPhotoResultSchema = Schema.Struct({
	/** What the image request refers to the photo by. */
	fileId: Schema.String,
});
