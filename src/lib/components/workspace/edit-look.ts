// Edit look, on each Cast card (#697): the user's own words for a character they wrote, or the
// parts of an AI look a reader checks. Saving changes the look the next images are drawn from.
import { Option, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';
import { ChangeCharacterLook } from '#lib/features/comics/client/change-character-look.ts';
import {
	DescribedLookSchema,
	LOOK_PARTS,
	type LookChange,
	type LookPart,
} from '#lib/features/comics/contracts/character-look.ts';
import { CharacterLookSchema } from '#lib/features/comics/contracts/written-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { CHARACTER_LOOK_MAX_LENGTH, CharacterSchema, type Character } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { characterErrors } from './add-character';
import textStyles from './text.module.css';
import lookStyles from './edit-look.module.css';
import dialogStyles from './dialog.module.css';
import kit from '../kit/controls.module.css';
import surface from '../kit/surfaces.module.css';

const PartsSchema = Schema.Struct({
	age: Schema.String,
	hair: Schema.String,
	eyes: Schema.String,
	build: Schema.String,
	top: Schema.String,
	bottom: Schema.String,
	footwear: Schema.String,
});
type Parts = typeof PartsSchema.Type;
const PartSchema = Schema.Literals(LOOK_PARTS);

const EditLookModel = Schema.Struct({
	open: Schema.Boolean,
	/** The user's words, for a character they wrote. */
	look: Schema.String,
	/** The AI look's parts, for a character the AI described. */
	parts: PartsSchema,
	/** The look field's error, or the parts left empty or too long. */
	lookError: Schema.NullOr(Schema.Literals(['missing', 'tooLong'])),
	partErrors: Schema.Array(PartSchema),
	/** The look is being kept: another press waits (REQ-032). */
	saving: Schema.Boolean,
	failed: Schema.Boolean,
	/** Said once a look is kept, until the dialog opens again. */
	saved: Schema.Boolean,
});
type EditLookModel = typeof EditLookModel.Type;

export const EditLookMessage = UiSchema.TaggedEnum({
	Opened: {},
	Closed: {},
	ChangedLook: { text: Schema.String },
	ChangedPart: { part: PartSchema, text: Schema.String },
	Submitted: {},
	Saved: {},
	Failed: {},
});

const EMPTY_PARTS: Parts = {
	age: '',
	hair: '',
	eyes: '',
	build: '',
	top: '',
	bottom: '',
	footwear: '',
};

/** The parts of an AI look the form edits, as the character has them now. */
export const partsOf = (character: Character): Parts => {
	const look = character.description;
	return look === undefined
		? EMPTY_PARTS
		: {
				age: look.apparentAge,
				hair: look.facialFeatures.hairStyleAndColor,
				eyes: look.facialFeatures.eyeColorAndShape,
				build: look.bodyType,
				top: look.defaultOutfit.top,
				bottom: look.defaultOutfit.bottom,
				footwear: look.defaultOutfit.footwear,
			};
};

/** The parts left empty or longer than a look may be. */
const partErrorsOf = (parts: Parts): ReadonlyArray<LookPart> =>
	LOOK_PARTS.filter((part) => {
		const text = parts[part].trim();
		return text === '' || text.length > CHARACTER_LOOK_MAX_LENGTH;
	});

const PART_LABELS: Record<LookPart, () => string> = {
	age: m.lookAge,
	hair: m.lookHair,
	eyes: m.lookEyes,
	build: m.lookBuild,
	top: m.lookTop,
	bottom: m.lookBottom,
	footwear: m.lookFootwear,
};

/** The change the form holds, decoded, or the errors it shows instead. */
const changeOf = (written: boolean, model: EditLookModel): Option.Option<LookChange> =>
	written
		? Schema.decodeUnknownOption(CharacterLookSchema)(model.look).pipe(
				Option.map((look) => ({ _tag: 'Written' as const, look })),
			)
		: Schema.decodeUnknownOption(DescribedLookSchema)(model.parts).pipe(
				Option.map((parts) => ({ _tag: 'Described' as const, parts })),
			);

export const EditLookFormNoDeps = Html.component({
	name: 'EditLookForm',
	props: Schema.Struct({ comicId: Schema.String, character: CharacterSchema }),
	model: EditLookModel,
	message: EditLookMessage,
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: (): EditLookModel => ({
		open: false,
		look: '',
		parts: EMPTY_PARTS,
		lookError: null,
		partErrors: [],
		saving: false,
		failed: false,
		saved: false,
	}),
	update: {
		// The form starts from the look as it is now, every time it opens.
		Opened: ($) => {
			const { character } = $.props;
			return $.evolve({
				open: true,
				look: character.look ?? '',
				parts: () => partsOf(character),
				lookError: null,
				partErrors: () => [],
				failed: false,
				saved: false,
			});
		},
		Closed: ($) => ($.model.saving ? $.model : $.evolve({ open: false })),
		ChangedLook: ($, { text }) => $.evolve({ look: text, lookError: null }),
		ChangedPart: ($, { part, text }) =>
			$.evolve({
				parts: (parts) => ({ ...parts, [part]: text }),
				partErrors: (errors) => errors.filter((other) => other !== part),
			}),
		Submitted: ($) => {
			if ($.model.saving) {
				return $.model;
			}
			const { comicId, character } = $.props;
			const written = character.description === undefined;
			const change = changeOf(written, $.model);
			if (Option.isNone(change)) {
				return written
					? $.evolve({ lookError: characterErrors(character.name, $.model.look).look })
					: $.evolve({ partErrors: () => partErrorsOf($.model.parts) });
			}
			return $.evolve({ saving: true, failed: false }).run(
				ChangeCharacterLook.make({ comicId, characterId: character.id, change: change.value }).pipe(
					Command.match({
						onSuccess: () => EditLookMessage.Saved(),
						onFailure: () => EditLookMessage.Failed(),
					}),
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		Saved: ($) => $.evolve({ saving: false, open: false, saved: true }),
		Failed: ($) => $.evolve({ saving: false, failed: true }),
	},
	view: (h, model) => {
		const { character } = h.props;
		const written = character.description === undefined;
		const id = `edit-look-${character.id}`;
		const lookLength = model.look.trim().length;
		const lookError =
			model.lookError === 'missing'
				? m.lookMissing()
				: model.lookError === 'tooLong'
					? m.lookTooLong({ max: CHARACTER_LOOK_MAX_LENGTH })
					: null;

		const writtenField = [
			h.label.class(textStyles.label).attr('for', `${id}-look`).children(m.characterLook()),
			h.textarea
				.class(kit.textarea)
				.attrs({
					id: `${id}-look`,
					rows: '4',
					'aria-describedby': [`${id}-look-hint`, lookError === null ? null : `${id}-look-error`]
						.filter((part) => part !== null)
						.join(' '),
					...(lookError === null ? {} : { 'aria-invalid': 'true' }),
				})
				.value(model.look)
				.on('input', ({ value }) => EditLookMessage.ChangedLook({ text: value })),
			h.p
				.class(lookLength > CHARACTER_LOOK_MAX_LENGTH ? textStyles.error : textStyles.hint)
				.attr('id', `${id}-look-hint`)
				.children(m.lookCount({ count: lookLength, max: CHARACTER_LOOK_MAX_LENGTH })),
			lookError === null
				? null
				: h.p.class(textStyles.error).attr('id', `${id}-look-error`).children(lookError),
		];

		const partField = (part: LookPart) => {
			const invalid = model.partErrors.includes(part);
			const fieldId = `${id}-${part}`;
			return h.div.key(part).children(
				h.label.class(textStyles.label).attr('for', fieldId).children(PART_LABELS[part]()),
				h.input
					.class(kit.field)
					.attrs({
						id: fieldId,
						type: 'text',
						...(invalid ? { 'aria-invalid': 'true', 'aria-describedby': `${fieldId}-error` } : {}),
					})
					.value(model.parts[part])
					.on('input', ({ value }) => EditLookMessage.ChangedPart({ part, text: value })),
				invalid
					? h.p.class(textStyles.error).attr('id', `${fieldId}-error`).children(m.lookPartMissing())
					: null,
			);
		};

		return h.div.class(lookStyles.editLook).children(
			Dialog(h, {
				props: { open: model.open, triggerId: model.open ? id : null },
				onEmit: {
					RequestedOpen: () => EditLookMessage.Opened(),
					RequestedClose: () => EditLookMessage.Closed(),
					Settled: () => undefined,
				},
				view: (dialog) =>
					h.div.children(
						dialog
							.trigger(
								h.button.class(kit.button).attrs({
									id,
									type: 'button',
									'aria-label': m.editLookOf({ name: character.name }),
								}),
							)
							.children(m.editLook()),
						dialog.portal(h.div)?.children(
							dialog.backdrop(h.div.class(surface.backdrop)),
							dialog.viewport(h.div.class(dialogStyles.dialogViewport)).children(
								dialog.popup(h.div.class(surface.dialog)).children(
									dialog
										.title(h.h2.class(textStyles.heading))
										.children(m.editLookOf({ name: character.name })),
									h.form
										.class(dialogStyles.dialogForm)
										.attr('novalidate', '')
										.on('submit', EditLookMessage.Submitted())
										.children(
											...(written ? writtenField : LOOK_PARTS.map(partField)),
											model.failed
												? h.p
														.class(textStyles.error)
														.attr('role', 'alert')
														.children(m.lookNotSaved())
												: null,
											h.div
												.class(dialogStyles.dialogActions)
												.children(
													h.button.class(kit.button).attr('type', 'submit').children(m.saveLook()),
													dialog
														.close(h.button.class(kit.button).attr('type', 'button'))
														.children(m.cancel()),
												),
										),
								),
							),
						),
					),
			}),
			// Always drawn, so a screen reader hears the look was kept (forms.md, "Controls").
			h.p
				.class(lookStyles.lookStatus)
				.attr('role', 'status')
				.children(model.saved ? m.lookSaved({ name: character.name }) : null),
		);
	},
});

export const EditLookForm = EditLookFormNoDeps.pipe(Component.provide(ChangeCharacterLook.layer));
