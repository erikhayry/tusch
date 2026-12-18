// Editing a panel's captions and dialogue in the inspector (REQ-019, REQ-020), and in a
// written comic its scene and new lines (REQ-524-4, REQ-524-5). Local only.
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
	/** A written comic's new line, said by one of its characters (REQ-524-4). */
	AddLine: { characterId: Schema.String, text: PanelTextSchema },
	/** A written comic's scene: what happens in the picture (REQ-524-5). */
	SetScene: { text: PanelTextSchema },
	Edit: { ...Place, text: PanelTextSchema },
	Remove: Place,
	/** Moves the text at `index` one place up (`-1`) or down (`1`). */
	Move: { ...Place, by: Schema.Literals([-1, 1]) },
});
export type PanelTextChange = typeof PanelTextChangeSchema.Type;
