import { Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { SetWriter } from '#lib/features/comics/client/set-writer.ts';
import {
	SetWriterInputSchema,
	WRITER_MAX_LENGTH,
} from '#lib/features/comics/contracts/set-writer.ts';
import { m } from '#lib/paraglide/messages.js';
import kit from '../kit/controls.module.css';
import styles from './comic-details.module.css';

export const WriterFormMessage = UiSchema.TaggedEnum({
	Changed: { text: Schema.String },
	Submitted: {},
	Cancelled: {},
	Saved: {},
	Failed: {},
});

/**
 * "Writer" in Cover and settings (#1030): one name or several, as typed, saved by Enter or
 * leaving the field as the title is. Empty takes it off the cover.
 */
export const WriterFormNoDeps = Html.component({
	name: 'WriterForm',
	props: Schema.Struct({ comicId: Schema.String, writer: Schema.String }),
	model: Schema.Struct({
		/** What is typed and not saved; null shows the comic's writer. */
		draft: Schema.NullOr(Schema.String),
		saving: Schema.Boolean,
		notSaved: Schema.Boolean,
	}),
	message: WriterFormMessage,
}).make({
	init: () => ({ draft: null, saving: false, notSaved: false }),
	update: {
		Changed: ($, { text }) => $.evolve({ draft: () => text, notSaved: false }),
		Submitted: ($) => {
			const { draft, saving } = $.model;
			if (draft === null || saving) {
				return $.model;
			}
			const input = Schema.decodeUnknownOption(SetWriterInputSchema)({
				comicId: $.props.comicId,
				writer: draft,
			});
			// The field takes no more than fits, so only a script gets here with too much.
			if (input._tag === 'None') {
				return $.evolve({ notSaved: true });
			}
			if (input.value.writer === $.props.writer) {
				return $.evolve({ draft: () => null, notSaved: false });
			}
			return $.evolve({ saving: true, notSaved: false }).run(
				SetWriter.make(input.value).pipe(
					Command.match({
						onSuccess: () => WriterFormMessage.Saved(),
						onFailure: () => WriterFormMessage.Failed(),
					}),
					// The new name is in the comic before the draft goes, so the old never flashes back.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		// Escape puts the name back, and nothing is saved, as in the title.
		Cancelled: ($) => $.evolve({ draft: () => null, notSaved: false }),
		Saved: ($) => $.evolve({ draft: () => null, saving: false }),
		Failed: ($) => $.evolve({ saving: false, notSaved: true }),
	},
	view: (h, { draft, notSaved }) =>
		h.form
			.class(styles.field)
			.attr('novalidate', '')
			.on('submit', WriterFormMessage.Submitted())
			.children(
				h.label.class(styles.label).attr('for', 'comic-writer').children(m.writerLabel()),
				h.input
					.class(kit.field)
					.attrs({
						id: 'comic-writer',
						type: 'text',
						autocomplete: 'off',
						maxlength: String(WRITER_MAX_LENGTH),
						'aria-describedby': notSaved ? 'comic-writer-error' : 'comic-writer-hint',
					})
					.value(draft ?? h.props.writer)
					.on('input', ({ value }) => WriterFormMessage.Changed({ text: value }))
					.on('change', () => WriterFormMessage.Submitted())
					.on('keydown', ({ key }) =>
						key === 'Escape' ? WriterFormMessage.Cancelled() : undefined,
					),
				h.p.class(styles.hint).attr('id', 'comic-writer-hint').children(m.writerHint()),
				notSaved
					? h.p
							.class(styles.error)
							.attrs({ id: 'comic-writer-error', role: 'alert' })
							.children(m.writerNotSaved())
					: null,
			),
});

export const WriterForm = WriterFormNoDeps.pipe(Component.provide(SetWriter.layer));
