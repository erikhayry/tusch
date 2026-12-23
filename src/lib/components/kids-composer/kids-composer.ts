import { Schema } from 'effect';
import { Command, Component, Router, UiSchema } from 'effect/ui';
import { Html, HtmlCommand } from 'effect/ui/html';
import { RadioGroup } from 'effect/ui/kit';
import { CreateKidsComic } from '#lib/features/comics/client/create-kids-comic.ts';
import {
	KidsComicInputSchema,
	KidsStyleSchema,
} from '#lib/features/comics/contracts/kids-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { CHARACTER_LOOK_MAX_LENGTH } from '#lib/types/comic.ts';
import { STYLES } from '../comic-styles/comic-styles';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './kids-composer.module.css';
import layout from '../composer/composer.module.css';
import submitStyles from '../composer/submit-bar.module.css';
import kit from '../kit/controls.module.css';

const Navigation = Router.navigable(AppRoute);

const TitleField = Html.ref('KidsComposer.title', 'input');
const NameField = Html.ref('KidsComposer.name', 'input');
const LookField = Html.ref('KidsComposer.look', 'textarea');
const AddButton = Html.ref('KidsComposer.add', 'button');

const CharacterRowSchema = Schema.Struct({
	/** Stays with the row while others are added and removed: its fields' ids and refs. */
	key: Schema.String,
	name: Schema.String,
	look: Schema.String,
});
type CharacterRow = typeof CharacterRowSchema.Type;

const KidsComposerModel = Schema.Struct({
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
type KidsComposerModel = typeof KidsComposerModel.Type;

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

type LookError = 'missing' | 'tooLong';

const lookError = (look: string): LookError | null =>
	look.trim() === ''
		? 'missing'
		: look.trim().length > CHARACTER_LOOK_MAX_LENGTH
			? 'tooLong'
			: null;

/** What is missing or wrong, field by field; the view shows it once Start writing is pressed. */
export const kidsErrors = (model: Pick<KidsComposerModel, 'title' | 'characters'>) => ({
	title: model.title.trim() === '',
	characters: model.characters.map((row) => ({
		key: row.key,
		name: row.name.trim() === '',
		look: lookError(row.look),
	})),
});

/** Something is still missing, so Start writing looks dimmed and says what (#792). */
const incomplete = (errors: ReturnType<typeof kidsErrors>) =>
	errors.title || errors.characters.some(({ name, look }) => name || look !== null);

/** The first field that is missing something, which takes focus (forms.md). */
const firstInvalid = (errors: ReturnType<typeof kidsErrors>) => {
	if (errors.title) {
		return HtmlCommand.focus(TitleField, () => Component.noop);
	}
	const row = errors.characters.find(({ name, look }) => name || look !== null);
	if (row === undefined) {
		return null;
	}
	return row.name
		? HtmlCommand.focus(NameField.at(row.key), () => Component.noop)
		: HtmlCommand.focus(LookField.at(row.key), () => Component.noop);
};

const LOOK_ERRORS: Record<LookError, () => string> = {
	missing: () => m.kidsLookMissing(),
	tooLong: () => m.kidsLookTooLong({ max: CHARACTER_LOOK_MAX_LENGTH }),
};

const newRow = (key: number): CharacterRow => ({ key: `c${key}`, name: '', look: '' });

const changeRow = (
	characters: ReadonlyArray<CharacterRow>,
	key: string,
	change: Partial<CharacterRow>,
) => characters.map((row) => (row.key === key ? { ...row, ...change } : row));

/**
 * The kids composer (docs/v2/ux-proposal.md, "Starting a kids comic"): one short form with
 * three questions, a title, one of six styles and the characters, each with a name and a look
 * in the child's own words. Start writing keeps the comic, with no AI and no key, and opens its
 * first panel.
 */
export const KidsComposerNoDeps = Html.component({
	name: 'KidsComposer',
	model: KidsComposerModel,
	message: KidsComposerMessage,
	// Read only so a language switch redraws the form in the new language (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({
		title: '',
		style: 'watercolour' as const,
		characters: [newRow(0)],
		added: 1,
		checked: false,
		writing: false,
		failed: false,
	}),
	update: {
		ChangedTitle: ($, { text }) => $.evolve({ title: text }),
		PickedStyle: ($, { value }) => {
			const style = Schema.decodeUnknownOption(KidsStyleSchema)(value);
			return style._tag === 'Some' ? $.evolve({ style: style.value }) : $.model;
		},
		ChangedName: ($, { key, text }) =>
			$.evolve({ characters: (rows) => changeRow(rows, key, { name: text }) }),
		ChangedLook: ($, { key, text }) =>
			$.evolve({ characters: (rows) => changeRow(rows, key, { look: text }) }),
		// The new row's name takes focus, so the child can type at once.
		AddedCharacter: ($) => {
			const row = newRow($.model.added);
			return $.evolve({
				characters: (rows) => [...rows, row],
				added: (added) => added + 1,
			}).run(HtmlCommand.focus(NameField.at(row.key), () => Component.noop));
		},
		// The removed row's button goes, so focus goes to Add another character (forms.md).
		RemovedCharacter: ($, { key }) =>
			$.model.characters.length <= 1
				? $.model
				: $.evolve({
						characters: (rows) => rows.filter((row) => row.key !== key),
					}).run(HtmlCommand.focus(AddButton, () => Component.noop)),
		Submitted: ($) => {
			// One comic, however often it is pressed (REQ-032).
			if ($.model.writing) {
				return $.model;
			}
			const input = Schema.decodeUnknownOption(KidsComicInputSchema)({
				title: $.model.title,
				style: $.model.style,
				characters: $.model.characters.map(({ name, look }) => ({ name, look })),
			});
			if (input._tag === 'None') {
				const focus = firstInvalid(kidsErrors($.model));
				const next = $.evolve({ checked: true, failed: false });
				return focus === null ? next : next.run(focus);
			}
			return $.evolve({ writing: true, failed: false }).run(
				CreateKidsComic.make({ input: input.value }).pipe(
					Command.match({
						onSuccess: ({ comicId, panelId }) =>
							KidsComposerMessage.Succeeded({ comicId, panelId }),
						onFailure: () => KidsComposerMessage.Failed(),
					}),
					// The library has the comic before its panel's address opens, so it is found.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		Succeeded: ($, { comicId, panelId }) =>
			$.run(Navigation.Panel.push({ params: { comicId, panelId } }).pipe(Command.asNoop)),
		Failed: ($) => $.evolve({ writing: false, failed: true }),
	},
	view: (h, model) => {
		const errors = kidsErrors(model);
		const titleInvalid = model.checked && errors.title;

		const titleField = h.div.class(styles.field).children(
			h.label.class(styles.question).attr('for', 'kids-title').children(m.kidsTitleLabel()),
			h.input
				.class(kit.field)
				.ref(TitleField)
				.attrs({
					id: 'kids-title',
					type: 'text',
					...(titleInvalid
						? { 'aria-invalid': 'true', 'aria-describedby': 'kids-title-error' }
						: {}),
				})
				.value(model.title)
				.on('input', ({ value }) => KidsComposerMessage.ChangedTitle({ text: value })),
			titleInvalid
				? h.p.class(styles.error).attr('id', 'kids-title-error').children(m.kidsTitleMissing())
				: null,
		);

		// The styles: large pictures, one stop for Tab, the arrows pick (REQ-306-1).
		const styleField = h.section
			.class(styles.field)
			.attr('aria-labelledby', 'kids-style-title')
			.children(
				h.h3.class(styles.question).attr('id', 'kids-style-title').children(m.kidsPickStyle()),
				RadioGroup(h, {
					key: 'kids-style',
					props: {
						value: model.style,
						required: true,
						items: KidsStyleSchema.literals.map((value) => ({ value })),
					},
					onEmit: { Picked: ({ value }) => KidsComposerMessage.PickedStyle({ value }) },
					view: (group) =>
						group
							.root(h.div.class(styles.styleGrid).attr('aria-labelledby', 'kids-style-title'))
							.children(
								KidsStyleSchema.literals.map((value) =>
									group
										.radio({
											element: h.button
												.class(styles.styleCard)
												.key(value)
												.attr('aria-labelledby', `kids-style-${value}`),
											value,
										})
										.children(
											h.img.class(styles.stylePicture).attrs({
												src: `/styles/${value}.webp`,
												alt: '',
												width: '400',
												height: '300',
											}),
											h.span.class(styles.styleName).children(
												group.indicator({
													element: h.span.class(styles.indicator),
													value,
													keepMounted: true,
												}),
												h.span.attr('id', `kids-style-${value}`).children(STYLES[value].name()),
											),
										),
								),
							),
				}),
			);

		const characterRow = (row: CharacterRow, index: number) => {
			const rowErrors = errors.characters[index];
			const nameInvalid = model.checked && rowErrors?.name === true;
			const lookError = model.checked ? (rowErrors?.look ?? null) : null;
			const id = (part: string) => `kids-${row.key}-${part}`;
			const number = index + 1;
			return h.fieldset
				.key(row.key)
				.class(styles.character)
				.children(
					h.legend.class(styles.legend).children(m.kidsCharacterNumber({ number })),
					h.div.class(styles.field).children(
						h.label.class(styles.label).attr('for', id('name')).children(m.characterName()),
						h.input
							.class(kit.field)
							.ref(NameField.at(row.key))
							.attrs({
								id: id('name'),
								type: 'text',
								...(nameInvalid
									? { 'aria-invalid': 'true', 'aria-describedby': id('name-error') }
									: {}),
							})
							.value(row.name)
							.on('input', ({ value }) =>
								KidsComposerMessage.ChangedName({ key: row.key, text: value }),
							),
						nameInvalid
							? h.p.class(styles.error).attr('id', id('name-error')).children(m.kidsNameMissing())
							: null,
					),
					h.div.class(styles.field).children(
						h.label.class(styles.label).attr('for', id('look')).children(m.kidsCharacterLook()),
						h.textarea
							.class(kit.textarea)
							.ref(LookField.at(row.key))
							.attrs({
								id: id('look'),
								rows: '3',
								...(lookError === null
									? {}
									: { 'aria-invalid': 'true', 'aria-describedby': id('look-error') }),
							})
							.value(row.look)
							.on('input', ({ value }) =>
								KidsComposerMessage.ChangedLook({ key: row.key, text: value }),
							),
						lookError === null
							? null
							: h.p
									.class(styles.error)
									.attr('id', id('look-error'))
									.children(LOOK_ERRORS[lookError]()),
					),
					// A comic needs at least one character, so the only one can't be removed.
					model.characters.length > 1
						? h.button
								.class(kit.button)
								.attr('type', 'button')
								.on('click', KidsComposerMessage.RemovedCharacter({ key: row.key }))
								.children(m.kidsRemoveCharacter({ number }))
						: null,
				);
		};

		const charactersField = h.section
			.class(styles.field)
			.attr('aria-labelledby', 'kids-characters-title')
			.children(
				h.h3
					.class(styles.question)
					.attr('id', 'kids-characters-title')
					.children(m.kidsCharacters()),
				model.characters.map(characterRow),
				h.button
					.class(kit.button)
					.ref(AddButton)
					.attr('type', 'button')
					.on('click', KidsComposerMessage.AddedCharacter())
					.children(m.kidsAddCharacter()),
			);

		const missing = incomplete(errors);

		// The New comic dialog's layout (#792): the styles in their column, the title and the
		// characters beside them, and Start writing in the footer under those.
		return h.form
			.class(layout.form)
			.attr('novalidate', '')
			.on('submit', KidsComposerMessage.Submitted())
			.children(
				h.div.class(layout.styleColumn).children(styleField),
				h.div
					.class(layout.rest)
					.children(
						h.p.class(styles.hint).children(m.kidsComicHint()),
						titleField,
						charactersField,
					),
				h.div.class(submitStyles.submitBar).children(
					model.failed
						? h.p.class(styles.error).attr('role', 'alert').children(m.comicNotWritten())
						: null,
					// Dimmed, yet it can be focused and pressed, to mark what is missing (REQ-754-3).
					missing
						? h.p.class(styles.hint).attr('id', 'kids-missing').children(m.missingKidsFields())
						: null,
					h.button
						.class(kit.primary)
						.attrs({
							type: 'submit',
							...(missing ? { 'data-incomplete': 'true', 'aria-describedby': 'kids-missing' } : {}),
						})
						.children(m.kidsStartWriting()),
				),
			);
	},
});

export const KidsComposer = KidsComposerNoDeps.pipe(Component.provide(CreateKidsComic.layer));
