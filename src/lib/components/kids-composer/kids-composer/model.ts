// The kids comic form's Model and Messages, what is missing in it, and its definition, which the parts of its view are written with.
import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { KidsStyleSchema } from '#lib/features/comics/contracts/kids-comic.ts';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../../preferences/preferences';

const CharacterRowSchema = Schema.Struct({
	/** Stays with the row while others are added and removed: its fields' ids and refs. */
	key: Schema.String,
	name: Schema.String,
	look: Schema.String,
});
export type CharacterRow = typeof CharacterRowSchema.Type;

export const KidsComposerModel = Schema.Struct({
	title: Schema.String,
	style: KidsStyleSchema,
	characters: Schema.Array(CharacterRowSchema),
	/** How many rows have been added: the next row's key. */
	added: Schema.Number,
	/** Start writing was pressed with something missing, so what is missing is marked. */
	checked: Schema.Boolean,
	writing: Schema.Boolean,
	failed: Schema.Boolean,
});
export type KidsComposerModel = typeof KidsComposerModel.Type;

export const KidsComposerMessage = UiSchema.TaggedEnum({
	ChangedTitle: { text: Schema.String },
	PickedStyle: { value: Schema.String },
	ChangedName: { key: Schema.String, text: Schema.String },
	ChangedLook: { key: Schema.String, text: Schema.String },
	AddedCharacter: {},
	RemovedCharacter: { key: Schema.String },
	Submitted: {},
	Succeeded: { comicId: Schema.String, panelId: Schema.String },
	Failed: {},
});

export type LookError = 'missing' | 'tooLong';

const lookError = (look: string): LookError | null => {
	if (look.trim() === '') {
		return 'missing';
	}
	return look.trim().length > CHARACTER_LOOK_MAX_LENGTH ? 'tooLong' : null;
};

/** What is missing or wrong, field by field; the view shows it once Start writing is pressed. */
export const kidsErrors = (model: Pick<KidsComposerModel, 'title' | 'characters'>) => ({
	title: model.title.trim() === '',
	characters: model.characters.map((row) => ({
		key: row.key,
		name: row.name.trim() === '',
		look: lookError(row.look),
	})),
});

/** What the component is; its handlers are slices of it, grouped by what they are about. */
export const KidsComposerDef = Html.component({
	name: 'KidsComposer',
	model: KidsComposerModel,
	message: KidsComposerMessage,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
});
