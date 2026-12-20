import { Option, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Field, Select, Switch } from 'effect/ui/kit';
import { SetBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
import {
	isColourCode,
	normaliseColourCode,
	SetBoxLooksInputSchema,
} from '#lib/features/comics/contracts/set-box-looks.ts';
import { m } from '#lib/paraglide/messages.js';
import { type BoxLooks, type Comic, ComicSchema, PresetStyleSchema } from '#lib/types/comic.ts';
import { boxLookStylesOf, lookBox } from '../box-looks/box-looks';
import { STYLES } from '../comic-styles/comic-styles';
import styles from './comic-details.module.css';
import kit from '../kit/controls.module.css';

/** The two boxes whose looks can change. */
const LookKindSchema = Schema.Literals(['caption', 'speech']);
type LookKind = typeof LookKindSchema.Type;

const PerKind = <S extends Schema.Top>(schema: S) =>
	Schema.Struct({ caption: schema, speech: schema });

export const BoxLooksFormMessage = UiSchema.TaggedEnum({
	OpenedPicker: { kind: LookKindSchema },
	ClosedPicker: {},
	PickedLook: { kind: LookKindSchema, value: Schema.String },
	ToggledOwn: { kind: LookKindSchema },
	ChangedCode: { kind: LookKindSchema, code: Schema.String },
	Submitted: {},
	Saved: {},
	Failed: {},
});

const BoxLooksFormModel = Schema.Struct({
	/** What was changed here and not saved yet; the saved looks show until then. */
	picked: PerKind(Schema.NullOr(PresetStyleSchema)),
	own: PerKind(Schema.NullOr(Schema.Boolean)),
	codes: PerKind(Schema.NullOr(Schema.String)),
	/** Save was pressed with a code that isn't a colour (REQ-540-6). */
	refused: PerKind(Schema.Boolean),
	openPicker: Schema.NullOr(LookKindSchema),
	saving: Schema.Boolean,
	notice: Schema.NullOr(Schema.Literals(['saved', 'notSaved'])),
});
type BoxLooksFormModel = typeof BoxLooksFormModel.Type;

const COLOUR_KEY = { caption: 'captionColour', speech: 'speechColour' } as const;

const WORDS: Record<
	LookKind,
	{ look: () => string; own: () => string; code: () => string; sample: () => string }
> = {
	caption: {
		look: m.captionLook,
		own: m.ownCaptionColour,
		code: m.captionColourCode,
		sample: m.captionSample,
	},
	speech: {
		look: m.speechBubbleLook,
		own: m.ownBubbleColour,
		code: m.speechColourCode,
		sample: m.speechSample,
	},
};

const LOOK_CHOICES = PresetStyleSchema.literals.map((value) => ({
	value,
	label: () => STYLES[value].name(),
}));

/** The form's view of one box: what it shows now, saved or changed here. */
const draftOf = (model: BoxLooksFormModel, saved: BoxLooks, kind: LookKind) => {
	const savedColour = saved[COLOUR_KEY[kind]];
	const own = model.own[kind] ?? savedColour !== undefined;
	const code = model.codes[kind] ?? savedColour ?? '';
	return { look: model.picked[kind] ?? saved[kind], own, code };
};

/** The looks as they would be saved, with each own colour only while it is on and valid. */
const draftLooks = (model: BoxLooksFormModel, comic: Comic): BoxLooks => {
	const saved = boxLookStylesOf(comic);
	const caption = draftOf(model, saved, 'caption');
	const speech = draftOf(model, saved, 'speech');
	const colour = (draft: typeof caption) =>
		draft.own && isColourCode(draft.code) ? normaliseColourCode(draft.code) : undefined;
	const captionColour = colour(caption);
	const speechColour = colour(speech);
	return {
		caption: caption.look,
		speech: speech.look,
		...(captionColour !== undefined && { captionColour }),
		...(speechColour !== undefined && { speechColour }),
	};
};

const cleared = {
	picked: () => ({ caption: null, speech: null }),
	own: () => ({ caption: null, speech: null }),
	codes: () => ({ caption: null, speech: null }),
	refused: () => ({ caption: false, speech: false }),
};

/**
 * The looks of a comic's captions and speech bubbles (REQ-498, REQ-540): a style's look for
 * each, with a live sample, and an own colour as `#RRGGBB`. Saved together with one button;
 * a code that isn't a colour is refused next to its field and nothing is saved.
 */
export const BoxLooksFormNoDeps = Html.component({
	name: 'BoxLooksForm',
	props: Schema.Struct({ comic: ComicSchema }),
	model: BoxLooksFormModel,
	message: BoxLooksFormMessage,
}).make({
	init: () => ({
		picked: { caption: null, speech: null },
		own: { caption: null, speech: null },
		codes: { caption: null, speech: null },
		refused: { caption: false, speech: false },
		openPicker: null,
		saving: false,
		notice: null,
	}),
	update: {
		OpenedPicker: ($, { kind }) => $.evolve({ openPicker: () => kind }),
		ClosedPicker: ($) => $.evolve({ openPicker: () => null }),
		PickedLook: ($, { kind, value }) => {
			const look = Schema.decodeUnknownOption(PresetStyleSchema)(value);
			return $.evolve({
				openPicker: () => null,
				notice: () => null,
				picked: (picked) => ({ ...picked, [kind]: Option.getOrElse(look, () => picked[kind]) }),
			});
		},
		ToggledOwn: ($, { kind }) => {
			const saved = boxLookStylesOf($.props.comic);
			const on = draftOf($.model, saved, kind).own;
			return $.evolve({ notice: () => null, own: (own) => ({ ...own, [kind]: !on }) });
		},
		ChangedCode: ($, { kind, code }) =>
			$.evolve({ notice: () => null, codes: (codes) => ({ ...codes, [kind]: code }) }),
		Submitted: ($) => {
			if ($.model.saving) {
				return $.model;
			}
			const saved = boxLookStylesOf($.props.comic);
			const refused = (kind: LookKind) => {
				const draft = draftOf($.model, saved, kind);
				return draft.own && !isColourCode(draft.code);
			};
			const refusal = { caption: refused('caption'), speech: refused('speech') };
			if (refusal.caption || refusal.speech) {
				return $.evolve({ refused: () => refusal, notice: () => null });
			}
			const input = Schema.decodeUnknownOption(SetBoxLooksInputSchema)({
				comicId: $.props.comic.id,
				boxLooks: draftLooks($.model, $.props.comic),
			});
			if (input._tag === 'None') {
				return $.model;
			}
			return $.evolve({ saving: true, notice: () => null, refused: cleared.refused }).run(
				SetBoxLooks.make(input.value).pipe(
					Command.match({
						onSuccess: () => BoxLooksFormMessage.Saved(),
						onFailure: () => BoxLooksFormMessage.Failed(),
					}),
					// The saved looks show before the status says so.
					Command.afterRefetch('10 seconds'),
				),
			);
		},
		Saved: ($) => $.evolve({ ...cleared, saving: false, notice: () => 'saved' as const }),
		Failed: ($) => $.evolve({ saving: false, notice: () => 'notSaved' as const }),
	},
	view: (h, model) => {
		const comic = h.props.comic;
		const saved = boxLookStylesOf(comic);
		const preview = { style: comic.style, boxLooks: draftLooks(model, comic) };

		const picker = (kind: LookKind, look: string) => {
			const open = model.openPicker === kind;
			return Select(h, {
				key: `look-${kind}`,
				props: {
					open,
					items: LOOK_CHOICES.map(({ value, label }) => ({ value, label: label() })),
					value: look,
				},
				onEmit: {
					RequestedOpen: () => BoxLooksFormMessage.OpenedPicker({ kind }),
					RequestedClose: () => BoxLooksFormMessage.ClosedPicker(),
					Picked: ({ value }) => BoxLooksFormMessage.PickedLook({ kind, value: String(value) }),
					Settled: () => undefined,
				},
				view: (select) =>
					h.div
						.class(styles.field)
						.children(
							select.label(h.div.class(styles.label)).children(WORDS[kind].look()),
							select
								.trigger(
									h.button
										.class(kit.field)
										.attrs({ type: 'button', 'aria-describedby': 'box-looks-hint' }),
								)
								.children(select.value(h.span)),
							select
								.positioner(h.div)
								.children(
									select
										.popup(h.div.class(styles.options))
										.children(
											open &&
												LOOK_CHOICES.map(({ value, label }) =>
													select
														.item({ element: h.div.class(styles.option), value })
														.children(select.itemText(h.div).children(label())),
												),
										),
								),
						),
			});
		};

		const colour = (kind: LookKind, code: string) => {
			const invalid = model.refused[kind] && !isColourCode(code);
			return Field(h, {
				key: `colour-${kind}`,
				props: { invalid, described: true },
				view: (field) =>
					field.root(h.div.class(styles.field)).children(
						field.label(h.label.class(styles.label)).children(WORDS[kind].code()),
						field.control(
							h.input
								.class(kit.field)
								.attrs({ type: 'text', autocomplete: 'off', spellcheck: 'false' })
								.attr('placeholder', '#RRGGBB')
								.value(code)
								.on('input', ({ value }) => BoxLooksFormMessage.ChangedCode({ kind, code: value })),
						),
						field.description(h.p.class(styles.hint)).children(m.ownColourHint()),
						invalid ? field.error(h.p.class(styles.error))?.children(m.invalidColourCode()) : null,
					),
			});
		};

		const row = (kind: LookKind) => {
			const draft = draftOf(model, saved, kind);
			return h.div.class(styles.lookRow).children(
				picker(kind, draft.look),
				h.div
					.class(styles.samples)
					.attr('aria-hidden', 'true')
					.children(
						lookBox(h, preview, kind, WORDS[kind].sample()),
						kind === 'caption' ? lookBox(h, preview, 'title', comic.title) : null,
					),
				Switch(h, {
					props: { checked: draft.own },
					onToggle: () => BoxLooksFormMessage.ToggledOwn({ kind }),
					view: (parts) =>
						h.label
							.class(styles.switchRow)
							.children(
								parts
									.root(h.button.class(kit.switch))
									.children(parts.thumb(h.span.class(kit.thumb))),
								WORDS[kind].own(),
							),
				}),
				draft.own ? colour(kind, draft.code) : null,
			);
		};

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
						row('caption'),
						row('speech'),
					),
				h.button
					.class(kit.primary)
					.attr('type', 'submit')
					.disabled(model.saving)
					.children(m.saveBoxLooks()),
				// Always rendered, so a screen reader hears the change (forms.md, "Controls").
				h.p
					.attr('role', 'status')
					.class(model.notice === 'notSaved' ? styles.error : styles.hint)
					.children(
						model.notice === 'saved'
							? m.boxLooksSaved()
							: model.notice === 'notSaved'
								? m.boxLooksNotSaved()
								: '',
					),
			);
	},
});

export const BoxLooksForm = BoxLooksFormNoDeps.pipe(Component.provide(SetBoxLooks.layer));
