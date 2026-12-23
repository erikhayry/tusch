// Fix crop: new boxes for one character in a panel's image.
import { Effect } from 'effect';
import {
	type FixCharacterCropInput,
	FixCharacterCropResultSchema,
} from '#lib/features/panels/contracts/fix-character-crop.ts';
import { CharacterBoxesSchema } from '#lib/types/comic.ts';
import { type AiCredentials, AiGateway, TEXT_SCHEMA } from '../ai/ai-gateway';
import { readAnswer } from './ai-output';
import { buildFixCharacterCropMessages } from './image-messages';
import { asResult, invalid, toGenerationError } from './results';

type Box = {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
};

/**
 * The crop is cut from the image in the browser, so a box outside the picture would give an
 * empty or shifted crop. Whole pixels only, like the stored sizes.
 */
const isInsideImage = (box: Box, width: number, height: number) =>
	[box.x, box.y, box.width, box.height].every(Number.isInteger) &&
	box.x >= 0 &&
	box.y >= 0 &&
	box.width > 0 &&
	box.height > 0 &&
	box.x + box.width <= width &&
	box.y + box.height <= height;

/** Asks for new boxes only; the browser crops its stored panel image (REQ-219-1). */
export const fixCharacterCrop = Effect.fn('fixCharacterCrop')(function* (
	input: FixCharacterCropInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.fixCharacterCrop,
				responseSchema: CharacterBoxesSchema,
				messages: buildFixCharacterCropMessages(input),
				imageUrls: [input.image],
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const boxes = yield* readAnswer(CharacterBoxesSchema, output);
	if (
		!isInsideImage(boxes.head, input.width, input.height) ||
		!isInsideImage(boxes.full, input.width, input.height)
	) {
		return yield* invalid('the boxes lie outside the image');
	}
	return yield* asResult(FixCharacterCropResultSchema, boxes);
});
