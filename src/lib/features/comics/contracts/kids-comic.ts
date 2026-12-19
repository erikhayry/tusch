// A kids comic, as its composer asks for it (docs/v2/ux-proposal.md, "Starting a kids comic").
// Local only: no request, and no key.
import { Schema } from 'effect';
import { ComicTitleSchema } from './rename-comic';
import { CharacterInputSchema } from './written-comic';

/** The six styles a child picks from, in the order they are shown; no Custom style. */
export const KidsStyleSchema = Schema.Literals([
	'watercolour',
	'crayon',
	'pixel-art',
	'anime',
	'pencil-sketch',
	'pop-art',
]);

/** A title, one of the six styles, and at least one character with a name and a look. */
export const KidsComicInputSchema = Schema.Struct({
	title: ComicTitleSchema,
	style: KidsStyleSchema,
	characters: Schema.NonEmptyArray(CharacterInputSchema),
});
export type KidsComicInput = typeof KidsComicInputSchema.Type;
