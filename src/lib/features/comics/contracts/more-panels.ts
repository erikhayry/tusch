// The next part of a long comic (#1074): a comic of more than PART_PANELS panels is written in
// several requests, since one for 100 panels runs past the function's time limit. The first part
// is Create comic's own request, with `inParts`; each later one is this.
import { Schema } from 'effect';
import { m } from '#lib/paraglide/messages.js';
import { ComicSchema } from '#lib/types/comic.ts';
import { type CreateComicInput, CreateComicInputSchema } from './create-comic';
import { CharacterPromptSchema, PanelPromptSchema } from './prompts';
import { outlinePanels } from './story-outline';

/** The most panels one request writes. */
export const PART_PANELS = 20;

/** How many panels a request asks for in all, or nothing when the AI picks the count. */
export const totalPanels = ({ outline, panelCount }: CreateComicInput) =>
	outline === undefined ? panelCount : outlinePanels(outline);

/** The panels a part writes, counted from 1; none when the parts before it wrote them all. */
export const partRange = (total: number, part: number) => {
	const from = part * PART_PANELS + 1;
	return from > total ? null : { from, to: Math.min(from + PART_PANELS - 1, total), total };
};

export const MorePanelsInputSchema = Schema.Struct({
	/** The request the comic is made from, as its first part got it. */
	request: CreateComicInputSchema,
	/** Which part to write, counted from 0; part 0 is Create comic's. */
	part: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
	/** The comic as far as it is written. */
	title: Schema.String,
	characters: Schema.Array(CharacterPromptSchema),
	panels: Schema.Array(PanelPromptSchema),
}).check(
	Schema.makeFilter(({ request, part }) =>
		partRange(totalPanels(request) ?? 0, part) === null
			? { path: ['part'], issue: m.createComicPanelCountError() }
			: undefined,
	),
);
export type MorePanelsInput = typeof MorePanelsInputSchema.Type;

/** The part's panels, and the characters it brought into the story. */
export const MorePanelsResultSchema = Schema.Struct({
	characters: ComicSchema.fields.characters,
	panels: ComicSchema.fields.panels,
});
export type MorePanelsResult = typeof MorePanelsResultSchema.Type;
