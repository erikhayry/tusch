// A character's crop fixed by the AI: it finds the character again in the panel image and
// answers new boxes; the browser cuts the crops from the stored image (REQ-219-1).
import { Schema } from 'effect';
import { CharacterBoxesSchema } from '#lib/types/comic.ts';
import { CharacterPromptSchema, DataUrlSchema } from '../../comics/contracts/prompts';

const PositiveInt = Schema.Int.check(Schema.isGreaterThan(0));

export const FixCharacterCropInputSchema = Schema.Struct({
	character: CharacterPromptSchema,
	/** The panel's current image, read from this browser's storage. */
	image: DataUrlSchema,
	width: PositiveInt,
	height: PositiveInt,
	/** The boxes the crop was cut at; a hint that may be wrong. A second fix starts here (REQ-228-1). */
	current: Schema.optionalKey(CharacterBoxesSchema),
});
export type FixCharacterCropInput = typeof FixCharacterCropInputSchema.Type;

export { CharacterBoxesSchema as FixCharacterCropResultSchema } from '#lib/types/comic.ts';
