// The box looks form's Model and Messages, and its definition, which the parts of its view are written with.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { BoxRadiusSchema, ComicSchema, PresetStyleSchema } from '#lib/types/comic.ts';

/** The two boxes whose looks can change. */
const LookKindSchema = Schema.Literals(['caption', 'speech']);
export type LookKind = typeof LookKindSchema.Type;

const PerKind = <S extends Schema.Top>(schema: S) =>
	Schema.Struct({ caption: schema, speech: schema });

export const BoxLooksFormMessage = UiSchema.TaggedEnum({
	OpenedPicker: { kind: LookKindSchema },
	ClosedPicker: {},
	PickedLook: { kind: LookKindSchema, value: Schema.String },
	ToggledOwn: { kind: LookKindSchema },
	ChangedCode: { kind: LookKindSchema, code: Schema.String },
	CommittedCode: { kind: LookKindSchema },
	EscapedCode: { kind: LookKindSchema },
	MovedRadius: { kind: LookKindSchema, value: Schema.Number },
	CommittedRadius: { kind: LookKindSchema },
	UsedLookRadius: { kind: LookKindSchema },
	Submitted: {},
	Saved: {},
	Failed: {},
});

export const BoxLooksFormModel = Schema.Struct({
	/** What was changed here, which shows over the saved looks; each change is written at once. */
	picked: PerKind(Schema.NullOr(PresetStyleSchema)),
	own: PerKind(Schema.NullOr(Schema.Boolean)),
	codes: PerKind(Schema.NullOr(Schema.String)),
	/** A radius moved here, or the look's own corners chosen again (#786). */
	radii: PerKind(Schema.NullOr(BoxRadiusSchema)),
	lookRadius: PerKind(Schema.Boolean),
	/** A code that isn't a colour was entered, so nothing was written (REQ-540-6). */
	refused: PerKind(Schema.Boolean),
	openPicker: Schema.NullOr(LookKindSchema),
	/** The last write failed: the looks show as chosen, and an Alert says they aren't kept. */
	notSaved: Schema.Boolean,
});
export type BoxLooksFormModel = typeof BoxLooksFormModel.Type;

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const BoxLooksFormDef = Html.component({
	name: 'BoxLooksForm',
	props: Schema.Struct({ comic: ComicSchema }),
	model: BoxLooksFormModel,
	message: BoxLooksFormMessage,
});
