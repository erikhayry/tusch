// The storyboard's page changes (docs/v2/ux-proposal.md, "Storyboard (left)"): local only, no
// request. Each is one domain command and one write.
import { Schema } from 'effect';

/** Where a panel goes: a page's slot, or that page's "Not in comic" tray when `slot` is null. */
export const PanelPlaceSchema = Schema.Struct({
	page: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
	slot: Schema.NullOr(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))),
});
export type PanelPlace = typeof PanelPlaceSchema.Type;

/** The pages weren't changed: the comic, panel or place is gone, or the write failed. */
export class PagesFailure extends Schema.TaggedError<PagesFailure>()('PagesFailure', {}) {}
