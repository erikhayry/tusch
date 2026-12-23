// One box in the form: its look, a sample, its own colour and its corners.
import { Field, Select, Slider, Switch } from 'effect/ui/kit';
import { isColourCode } from '#lib/features/comics/contracts/set-box-looks.ts';
import { m } from '#lib/paraglide/messages.js';
import { PresetStyleSchema } from '#lib/types/comic.ts';
import { boxLookStylesOf, lookBox, lookRadiusOf } from '../../box-looks/box-looks';
import { STYLES } from '../../comic-styles/comic-styles';
import styles from '../comic-details.module.css';
import kit from '../../kit/controls.module.css';
import {
	BoxLooksFormDef,
	BoxLooksFormMessage,
	type BoxLooksFormModel,
	type LookKind,
} from './model';
import { draftLooks, draftOf } from './draft';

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

/** A box's look, picked from the styles. */
const picker = BoxLooksFormDef.fragment(
	(h, model: BoxLooksFormModel, kind: LookKind, look: string) => {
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
	},
);

/** A box's own colour, as a code. */
export const colour = BoxLooksFormDef.fragment(
	(h, model: BoxLooksFormModel, kind: LookKind, code: string) => {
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
	},
);

/** The corner radius, 0 to 24 px, with the look's own shown until the user sets one (#786). */
const corners = BoxLooksFormDef.fragment((h, kind: LookKind, draft: ReturnType<typeof draftOf>) => {
	const saved = boxLookStylesOf(h.props.comic);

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
});

/** A box: its look, a sample, its own colour and its corners. */
export const lookRow = BoxLooksFormDef.fragment((h, model: BoxLooksFormModel, kind: LookKind) => {
	const { comic } = h.props;
	const saved = boxLookStylesOf(comic);
	const preview = { style: comic.style, boxLooks: draftLooks(model, comic) };

	const draft = draftOf(model, saved, kind);
	return h.div.class(styles.lookRow).children(
		picker(h, model, kind, draft.look),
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
						parts.root(h.button.class(kit.switch)).children(parts.thumb(h.span.class(kit.thumb))),
						WORDS[kind].own(),
					),
		}),
		draft.own ? colour(h, model, kind, draft.code) : null,
		corners(h, kind, draft),
	);
});
