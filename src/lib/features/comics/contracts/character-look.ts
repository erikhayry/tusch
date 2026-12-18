// Editing a character's look on the Cast tab (#697): the user's own words for a character they
// wrote, or the parts of an AI look a reader checks.
import { Schema } from 'effect';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/comic.ts';
import { CharacterLookSchema } from './written-comic';

/** One part of an AI look, as typed: never empty, and no longer than a written look. */
const LookPartSchema = Schema.Trim.check(
	Schema.isNonEmpty(),
	Schema.isMaxLength(CHARACTER_LOOK_MAX_LENGTH),
);

/** The parts of an AI look the Cast card shows and edits; the rest is kept as it was. */
export const LOOK_PARTS = ['age', 'hair', 'eyes', 'build', 'top', 'bottom', 'footwear'] as const;
export type LookPart = (typeof LOOK_PARTS)[number];

export const DescribedLookSchema = Schema.Struct({
	age: LookPartSchema,
	hair: LookPartSchema,
	eyes: LookPartSchema,
	build: LookPartSchema,
	top: LookPartSchema,
	bottom: LookPartSchema,
	footwear: LookPartSchema,
});

/** A changed look: the user's words, or the AI look's parts (REQ-697-1). */
export const LookChangeSchema = Schema.Union([
	Schema.TaggedStruct('Written', { look: CharacterLookSchema }),
	Schema.TaggedStruct('Described', { parts: DescribedLookSchema }),
]);
export type LookChange = typeof LookChangeSchema.Type;
