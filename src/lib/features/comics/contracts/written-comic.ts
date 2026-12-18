// A comic the user writes, and the characters they add to it, without the AI (REQ-494).
// Local only: the composer and the Cast tab decode their fields with these schemas.
import { Schema } from 'effect';
import {
	CHARACTER_LOOK_MAX_LENGTH,
	ComicStyleSchema,
	ImageFormatSchema,
} from '#lib/types/comic.ts';
import { CustomStyleSchema } from './create-comic';
import { ComicTitleSchema } from './rename-comic';

/** Write my own asks for a title, a style and an image format (REQ-494-1, REQ-494-3). */
export const WrittenComicInputSchema = Schema.Struct({
	title: ComicTitleSchema,
	style: ComicStyleSchema,
	/** Only for a custom style, which needs it (REQ-97-2). */
	customStyle: Schema.optionalKey(CustomStyleSchema),
	imageFormat: ImageFormatSchema,
}).check(
	Schema.makeFilter((input) =>
		input.style !== 'custom' || input.customStyle !== undefined
			? undefined
			: { path: ['customStyle'], issue: 'A custom style needs its description' },
	),
);

/** A character's look, as the user writes it: what every image of them is drawn from. */
export const CharacterLookSchema = Schema.Trim.check(
	Schema.isNonEmpty(),
	Schema.isMaxLength(CHARACTER_LOOK_MAX_LENGTH),
);

/** Add character takes a name and a look (REQ-494-4, REQ-494-5). */
export const CharacterInputSchema = Schema.Struct({
	name: Schema.Trim.check(Schema.isNonEmpty()),
	look: CharacterLookSchema,
});
