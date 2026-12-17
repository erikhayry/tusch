// Editing a panel's captions and dialogue in the inspector (REQ-019, REQ-020). Local only.
import { Schema } from 'effect';

/** Which of a panel's texts an edit is about. */
export const PanelTextKindSchema = Schema.Literals(['caption', 'line']);
export type PanelTextKind = typeof PanelTextKindSchema.Type;

/** A caption or a line as typed: spaces around it go, and an empty one is refused. */
export const PanelTextSchema = Schema.Trim.check(Schema.isNonEmpty());

const Place = {
	kind: PanelTextKindSchema,
	index: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
};

/** One edit: each is one domain command and one write. */
export const PanelTextChangeSchema = Schema.TaggedUnion({
	AddCaption: { text: PanelTextSchema },
	Edit: { ...Place, text: PanelTextSchema },
	Remove: Place,
	/** Moves the text at `index` one place up (`-1`) or down (`1`). */
	Move: { ...Place, by: Schema.Literals([-1, 1]) },
});
export type PanelTextChange = typeof PanelTextChangeSchema.Type;
