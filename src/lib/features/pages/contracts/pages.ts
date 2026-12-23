// The storyboard's page changes (docs/v2/ux-proposal.md, "Storyboard (left)"): local only, no
// request. Each is one domain command and one write.
import { Schema } from 'effect';

/** Where a panel goes: a page's slot, or that page's "Not in comic" tray when `slot` is null. */
export const PanelPlaceSchema = Schema.Struct({
	page: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	slot: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
});
export type PanelPlace = typeof PanelPlaceSchema.Type;
export const samePlace = (a: PanelPlace, b: PanelPlace) => a.page === b.page && a.slot === b.slot;

/** A move: to a slot or a tray, or in a Panels comic to a place in its order (#896). */
export const PanelMoveSchema = Schema.Union([
	Schema.TaggedStruct('Place', { to: PanelPlaceSchema }),
	Schema.TaggedStruct('Order', { index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)) }),
]);
export type PanelMove = typeof PanelMoveSchema.Type;

/** The pages weren't changed: the comic, panel or place is gone, or the write failed. */
export class PagesFailure extends Schema.TaggedError<PagesFailure>()('PagesFailure', {}) {}
