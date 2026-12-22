// What the AI says of a new panel image (#881): it looks at the image against the brief, the
// characters' looks and the panels around it, and lists what matches and what doesn't.
import { Schema, Struct } from 'effect';
import { DataUrlSchema } from '../../comics/contracts/prompts';
import { PanelQuestionsInputSchema } from './panel-questions';

export const PanelReviewInputSchema = Schema.Struct({
	...Struct.pick(PanelQuestionsInputSchema.fields, [
		'panel',
		'before',
		'after',
		'characters',
		'attached',
		'instructions',
	]),
	/** The image that was just drawn. */
	image: DataUrlSchema,
	/**
	 * The approved portrait `image`, a landscape, was drawn from (#882): the check then says
	 * whether the two show the same picture.
	 */
	portrait: Schema.optionalKey(DataUrlSchema),
});
export type PanelReviewInput = typeof PanelReviewInputSchema.Type;

/**
 * One thing the AI looked for. A miss has `fix`, the sentence a redraw is asked with; a
 * match has none.
 */
export const PanelCheckSchema = Schema.Struct({
	text: Schema.String,
	ok: Schema.Boolean,
	fix: Schema.NullOr(Schema.String),
});
export type PanelCheck = typeof PanelCheckSchema.Type;

/** `checks` is empty when there is nothing to report: no card shows then. */
export const PanelReviewResultSchema = Schema.Struct({ checks: Schema.Array(PanelCheckSchema) });
export type PanelReviewResult = typeof PanelReviewResultSchema.Type;

/** The most checks a review lists. */
const CHECKS_MAX = 6;

/**
 * The checks worth showing, whatever the model returned: those that say something, cut to the
 * most a card lists, misses kept first in line for the cut. A miss with no fix of its own is
 * fixed by what it says.
 */
export const reportable = (checks: ReadonlyArray<PanelCheck>): PanelCheck[] => {
	const said = checks
		.map((check) => ({ ...check, text: check.text.trim() }))
		.filter(({ text }) => text !== '');
	const kept = new Set([...said.filter(({ ok }) => !ok), ...said].slice(0, CHECKS_MAX));
	return said
		.filter((check) => kept.has(check))
		.map((check) =>
			check.ok ? { ...check, fix: null } : { ...check, fix: check.fix?.trim() || check.text },
		);
};
