import { Option, Schema } from 'effect';
import { Command, Component } from 'effect/ui';
import { SetBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
import {
	isColourCode,
	SetBoxLooksInputSchema,
} from '#lib/features/comics/contracts/set-box-looks.ts';
import { m } from '#lib/paraglide/messages.js';
import { BoxRadiusSchema, type Comic, PresetStyleSchema } from '#lib/types/comic.ts';
import { boxLookStylesOf } from '../box-looks/box-looks';
import styles from './comic-details.module.css';
import {
	BoxLooksFormDef,
	BoxLooksFormMessage,
	type BoxLooksFormModel,
	type LookKind,
} from './box-looks-form/model';
import { draftLooks, draftOf } from './box-looks-form/draft';
import { lookRow } from './box-looks-form/look-row';

/** The write of the looks as they show now: one domain command, its result as a message. */
const write = (comic: Comic, model: BoxLooksFormModel) =>
	Schema.decodeUnknownOption(SetBoxLooksInputSchema)({
		comicId: comic.id,
		boxLooks: draftLooks(model, comic),
	}).pipe(
		Option.map((input) =>
			SetBoxLooks.make(input).pipe(
				Command.match({
					onSuccess: () => BoxLooksFormMessage.Saved(),
					onFailure: () => BoxLooksFormMessage.Failed(),
				}),
				// The written looks are in the comic before the next change is written.
				Command.afterRefetch('10 seconds'),
			),
		),
	);

/**
 * The step `next` with the looks as they show written at once (#806): one write at a time, and a
 * change made while one runs is written after it.
 */
/** The write of the looks as they show, if they decode: none or one Command, to `run`. */
const writesOf = (comic: Comic, model: BoxLooksFormModel) => Option.toArray(write(comic, model));

/**
 * The looks of a comic's captions and speech bubbles (REQ-498, REQ-540): a style's look for
 * each, with a live sample, a corner radius and an own colour as `#RRGGBB`. Each change is
 * written at once (#806); a code that isn't a colour is refused next to its field and nothing
 * is written.
 */
export const BoxLooksFormNoDeps = BoxLooksFormDef.make({
	init: () => ({
		picked: { caption: null, speech: null },
		own: { caption: null, speech: null },
		codes: { caption: null, speech: null },
		radii: { caption: null, speech: null },
		lookRadius: { caption: false, speech: false },
		refused: { caption: false, speech: false },
		openPicker: null,
		notSaved: false,
	}),
	update: {
		OpenedPicker: ($, { kind }) => $.evolve({ openPicker: () => kind }),
		ClosedPicker: ($) => $.evolve({ openPicker: () => null }),
		PickedLook: ($, { kind, value }) => {
			const look = Schema.decodeUnknownOption(PresetStyleSchema)(value);
			const next = $.evolve({
				openPicker: () => null,
				picked: (picked) => ({ ...picked, [kind]: Option.getOrElse(look, () => picked[kind]) }),
			});
			return next.run(...writesOf($.props.comic, next.model));
		},
		ToggledOwn: ($, { kind }) => {
			const saved = boxLookStylesOf($.props.comic);
			const on = draftOf($.model, saved, kind).own;
			const next = $.evolve({
				own: (own) => ({ ...own, [kind]: !on }),
				refused: (refused) => ({ ...refused, [kind]: false }),
			});
			return next.run(...writesOf($.props.comic, next.model));
		},
		ChangedCode: ($, { kind, code }) =>
			$.evolve({ codes: (codes) => ({ ...codes, [kind]: code }) }),
		// Enter or leaving the field writes the code; one that isn't a colour is refused next to
		// its field and nothing is written (REQ-540-6).
		CommittedCode: ($, { kind }) => {
			const draft = draftOf($.model, boxLookStylesOf($.props.comic), kind);
			if ($.model.codes[kind] === null) {
				return $.model;
			}
			if (draft.own && !isColourCode(draft.code)) {
				return $.evolve({ refused: (refused) => ({ ...refused, [kind]: true }) });
			}
			const next = $.evolve({ refused: (refused) => ({ ...refused, [kind]: false }) });
			return next.run(...writesOf($.props.comic, next.model));
		},
		// Escape puts the code back as it is saved.
		EscapedCode: ($, { kind }) =>
			$.evolve({
				codes: (codes) => ({ ...codes, [kind]: null }),
				refused: (refused) => ({ ...refused, [kind]: false }),
			}),
		MovedRadius: ($, { kind, value }) => {
			const radius = Schema.decodeUnknownOption(BoxRadiusSchema)(Math.round(value));
			if (radius._tag === 'None') {
				return $.model;
			}
			return $.evolve({
				radii: (radii) => ({ ...radii, [kind]: radius.value }),
				lookRadius: (look) => ({ ...look, [kind]: false }),
			});
		},
		// The radius is written when the thumb is let go, not at every step of a drag.
		CommittedRadius: ($) => $.run(...writesOf($.props.comic, $.model)),
		UsedLookRadius: ($, { kind }) => {
			const next = $.evolve({
				radii: (radii) => ({ ...radii, [kind]: null }),
				lookRadius: (look) => ({ ...look, [kind]: true }),
			});
			return next.run(...writesOf($.props.comic, next.model));
		},
		// Enter in a colour code: both codes as they are typed.
		Submitted: ($) => {
			const saved = boxLookStylesOf($.props.comic);
			const refused = (kind: LookKind) => {
				const draft = draftOf($.model, saved, kind);
				return draft.own && !isColourCode(draft.code);
			};
			const refusal = { caption: refused('caption'), speech: refused('speech') };
			const next = $.evolve({ refused: () => refusal });
			return refusal.caption || refusal.speech
				? next
				: next.run(...writesOf($.props.comic, next.model));
		},
		Saved: ($) => $.evolve({ notSaved: false }),
		Failed: ($) => $.evolve({ notSaved: true }),
	},
	view: (h, model) => {
		return h.form
			.class(styles.looks)
			.attr('novalidate', '')
			.on('submit', BoxLooksFormMessage.Submitted())
			.children(
				h.fieldset
					.class(styles.fieldset)
					.children(
						h.legend.class(styles.heading).children(m.boxLooks()),
						h.p.class(styles.hint).attr('id', 'box-looks-hint').children(m.boxLooksHint()),
						lookRow(h, model, 'caption'),
						lookRow(h, model, 'speech'),
					),
				// A failed write is an Alert until the next one is kept (forms.md, "Loading and errors").
				model.notSaved
					? h.p.attr('role', 'alert').class(styles.error).children(m.boxLooksNotSaved())
					: null,
			);
	},
});

export const BoxLooksForm = BoxLooksFormNoDeps.pipe(Component.provide(SetBoxLooks.layer));
