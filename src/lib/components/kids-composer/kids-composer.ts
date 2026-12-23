import { Schema } from 'effect';
import { Command, Component, Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { CreateKidsComic } from '#lib/features/comics/client/create-kids-comic.ts';
import {
	KidsComicInputSchema,
	KidsStyleSchema,
} from '#lib/features/comics/contracts/kids-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import styles from './kids-composer.module.css';
import layout from '../composer/composer.module.css';
import submitStyles from '../composer/submit-bar.module.css';
import kit from '../kit/controls.module.css';
import {
	type CharacterRow,
	KidsComposerDef,
	KidsComposerMessage,
	kidsErrors,
} from './kids-composer/model';
import { TitleField, styleField, titleField } from './kids-composer/title-and-style';
import { AddButton, LookField, NameField, charactersField } from './kids-composer/characters';

const Navigation = Router.navigable(AppRoute);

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
export const KidsComposerNoDeps = KidsComposerDef.make({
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
		const missing = incomplete(kidsErrors(model));

		// The New comic dialog's layout (#792): the styles in their column, the title and the
		// characters beside them, and Start writing in the footer under those.
		return h.form
			.class(layout.form)
			.attr('novalidate', '')
			.on('submit', KidsComposerMessage.Submitted())
			.children(
				h.div.class(layout.styleColumn).children(styleField(h, model)),
				h.div
					.class(layout.rest)
					.children(
						h.p.class(styles.hint).children(m.kidsComicHint()),
						titleField(h, model),
						charactersField(h, model),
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
