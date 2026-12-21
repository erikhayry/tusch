import { Option, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Field, Select, Slider, Switch } from 'effect/ui/kit';
import { SetBoxLooks } from '#lib/features/comics/client/set-box-looks.ts';
import {
	isColourCode,
	normaliseColourCode,
	SetBoxLooksInputSchema,
} from '#lib/features/comics/contracts/set-box-looks.ts';
import { m } from '#lib/paraglide/messages.js';
import {
	type BoxLooks,
	BoxRadiusSchema,
	type Comic,
	ComicSchema,
	PresetStyleSchema,
} from '#lib/types/comic.ts';
import { boxLookStylesOf, lookBox, lookRadiusOf } from '../box-looks/box-looks';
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
	CommittedCode: { kind: LookKindSchema },
	EscapedCode: { kind: LookKindSchema },
	MovedRadius: { kind: LookKindSchema, value: Schema.Number },
	CommittedRadius: { kind: LookKindSchema },
	UsedLookRadius: { kind: LookKindSchema },
	Submitted: {},
	Saved: {},
	Failed: {},
});

const BoxLooksFormModel = Schema.Struct({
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
type BoxLooksFormModel = typeof BoxLooksFormModel.Type;

const COLOUR_KEY = { caption: 'captionColour', speech: 'speechColour' } as const;
const RADIUS_KEY = { caption: 'captionRadius', speech: 'speechRadius' } as const;

const WORDS: Record<
	LookKind,
	{
		look: () => string;
		own: () => string;
		code: () => string;
		sample: () => string;
		radius: () => string;
	}
> = {
	caption: {
		look: m.captionLook,
		own: m.ownCaptionColour,
		code: m.captionColourCode,
		sample: m.captionSample,
		radius: m.captionRadius,
	},
	speech: {
		look: m.speechBubbleLook,
		own: m.ownBubbleColour,
		code: m.speechColourCode,
		sample: m.speechSample,
		radius: m.speechRadius,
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
	const look = model.picked[kind] ?? saved[kind];
	// The user's own radius, unless they chose the look's corners again (#786).
	const radius = model.lookRadius[kind]
		? undefined
		: (model.radii[kind] ?? saved[RADIUS_KEY[kind]]);
	return { look, own, code, radius };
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
		...(caption.radius !== undefined && { captionRadius: caption.radius }),
		...(speech.radius !== undefined && { speechRadius: speech.radius }),
	};
};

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
								.on('input', ({ value }) => BoxLooksFormMessage.ChangedCode({ kind, code: value }))
								// Written on Enter or when the field is left; Escape puts it back (#806).
								.on('change', () => BoxLooksFormMessage.CommittedCode({ kind }))
								.on('keydown', ({ key }) =>
									key === 'Escape' ? BoxLooksFormMessage.EscapedCode({ kind }) : undefined,
								),
						),
						field.description(h.p.class(styles.hint)).children(m.ownColourHint()),
						invalid ? field.error(h.p.class(styles.error))?.children(m.invalidColourCode()) : null,
					),
			});
		};

		// The corner radius, 0 to 24 px, with the look's own shown until the user sets one (#786).
		const corners = (kind: LookKind, draft: ReturnType<typeof draftOf>) => {
			const own = draft.radius !== undefined;
			const value = draft.radius ?? lookRadiusOf({ ...saved, [kind]: draft.look }, kind);
			const hintId = `radius-hint-${kind}`;
			const labelId = `radius-label-${kind}`;
			// A group named for its box, so each "Use the look's corners" says which box it resets.
			return h.div
				.class(styles.field)
				.attrs({ role: 'group', 'aria-labelledby': labelId })
				.children(
					h.div.class(styles.label).attr('id', labelId).children(WORDS[kind].radius()),
					Slider(h, {
						key: `radius-${kind}`,
						props: { value, min: 0, max: 24, step: 1 },
						onEmit: {
							Moved: ({ value: moved }) =>
								typeof moved === 'number'
									? BoxLooksFormMessage.MovedRadius({ kind, value: moved })
									: undefined,
							Committed: () => BoxLooksFormMessage.CommittedRadius({ kind }),
						},
						view: (slider) =>
							slider.root(h.div.class(styles.radiusRow)).children(
								slider.control(h.div.class(kit.slider)).children(
									slider.track(h.div.class(kit.track)).children(
										slider.indicator(h.div.class(kit.range)),
										slider.thumb({
											element: h.div.class(kit.sliderThumb),
											input: h.input.attrs({
												'aria-label': WORDS[kind].radius(),
												'aria-valuetext': m.radiusValue({ px: String(value) }),
												'aria-describedby': own ? undefined : hintId,
											}),
										}),
									),
								),
								slider
									.value(h.output.class(styles.radiusValue))
									.children(m.radiusValue({ px: String(value) })),
							),
					}),
					own
						? h.button
								.class(kit.button)
								.attr('type', 'button')
								.on('click', BoxLooksFormMessage.UsedLookRadius({ kind }))
								.children(m.useLookRadius())
						: h.p.class(styles.hint).attr('id', hintId).children(m.radiusFromLook()),
				);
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
				corners(kind, draft),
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
				// A failed write is an Alert until the next one is kept (forms.md, "Loading and errors").
				model.notSaved
					? h.p.attr('role', 'alert').class(styles.error).children(m.boxLooksNotSaved())
					: null,
			);
	},
});

export const BoxLooksForm = BoxLooksFormNoDeps.pipe(Component.provide(SetBoxLooks.layer));
