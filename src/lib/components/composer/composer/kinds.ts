// The kinds of comic, each a tab with its form, and the comic a new episode continues.
import type { View } from 'effect/ui';
import { makeTabs, Select } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { KidsComposer } from '../../kids-composer/kids-composer';
import { ComposerModeSchema } from '../composer-input';
import { waitingStrip } from '../../waiting-strip/waiting-strip';
import styles from '../composer.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { ComposerMessage, type ModeTab } from './messages';
import { ComposerDef, type ComposerModel, byHand, stepOf } from './model';
import { styleChoice } from './style-choice';
import {
	formatField,
	instructionsField,
	panelCountField,
	sourceField,
	storyKindField,
	titleField,
} from './fields';
import { submitBar } from './submit-bar';

// The modes, a Kit Tabs list at the top: the source the user typed stays when it switches.
const ModeTabs = makeTabs({ value: ComposerModeSchema });
/** The kinds, with the Library's card titles and hints (#787, #789). */
const MODES: ReadonlyArray<ModeTab> = [
	{ value: 'full', label: m.fullComic, hint: m.fullComicHint },
	{ value: 'strip', label: m.quickStrip, hint: m.quickStripCardHint },
	{ value: 'written', label: m.writeMyOwn, hint: m.writeMyOwnCardHint },
	{ value: 'kids', label: m.kidsComic, hint: m.kidsComicCardHint },
	{ value: 'episode', label: m.newEpisode, hint: m.newEpisodeCardHint },
];
/** From a comic, the composer makes its next episode, by the AI or by hand (REQ-499, REQ-581). */
const EPISODE_MODES: ReadonlyArray<ModeTab> = [
	{ value: 'episode', label: m.newEpisode },
	{ value: 'written', label: m.writeMyOwn },
];

/** The kinds offered: with AI switched off, only those made by hand (#1028). */
const modesOf = (fromComic: boolean, ai: boolean) => {
	const modes = fromComic ? EPISODE_MODES : MODES;
	if (ai) {
		return modes;
	}
	// From a comic, its next episode is by hand already, so there is nothing to choose.
	return modes.filter(({ value }) => value === 'episode' || (value === 'written' && !fromComic));
};

/** What the picked kind asks for, in order. */
const fields = ComposerDef.fragment(
	(h, model: ComposerModel, initial: View.Part<string, [], never>) => {
		const { ai } = h.reads.preferences;
		const hand = byHand(model.mode, ai);
		const handHint = ai ? m.writeMyOwnHint() : m.writeMyOwnNoAiHint();
		// A written comic starts from its title (REQ-494-1); a continued episode from the
		// earlier panels (REQ-499-4); the others from a source.
		const start = () => {
			if (hand) {
				return titleField(h, model, initial);
			}
			return model.mode === 'episode' && model.storyKind === 'continue'
				? null
				: sourceField(h, model, initial);
		};
		// The panel count, image format and instructions, always shown (#789). A quick strip
		// has none: no title, instructions, panel count or image format (REQ-583-1).
		const options = () => {
			if (model.mode === 'strip') {
				return null;
			}
			return hand
				? formatField(h, model)
				: [panelCountField(h, model), formatField(h, model), instructionsField(h, model)];
		};
		return [
			model.mode === 'strip' ? h.p.class(styles.hint).children(m.quickStripHint()) : null,
			hand ? h.p.class(styles.hint).children(handHint) : null,
			model.mode === 'episode' && !hand ? storyKindField(h, model) : null,
			start(),
			options(),
		];
	},
);

/** Two columns from the breakpoint: the styles, then the rest, ending with Create comic (#789). */
const form = ComposerDef.fragment(
	(h, model: ComposerModel, initial: View.Part<string, [], never>) => {
		return h.form
			.class(styles.form)
			.attr('novalidate', '')
			.on('submit', ComposerMessage.Submitted())
			.children(
				h.div.class(styles.fields).children(
					h.div
						.class(styles.styleColumn)
						.attr('data-waiting', model.running ? '' : undefined)
						.children(
							// While the comic is written, a strip to read takes the styles' place (#823).
							...(model.running ? [waitingStrip(h)] : styleChoice(h, model)),
						),
					h.div
						.class(styles.rest)
						// Its fields are disabled while the comic is made, so nothing in this scroll
						// box takes focus: the box does, for the keyboard to scroll it (#943).
						.attrs(
							model.running
								? { tabindex: '0', role: 'group', 'aria-label': m.composerDetailsLabel() }
								: {},
						)
						.children(
							// What was typed stays in view while the AI works, and can't be changed
							// (#790). The scroll box is outside it: axe counts nothing inside a disabled
							// fieldset as able to take focus.
							h.fieldset
								.class(styles.fields)
								.attrs(model.running ? { disabled: '' } : {})
								.children(...fields(h, model, initial)),
						),
				),
				submitBar(h, model),
			);
	},
);

/** The earlier comic, picked from the library's (#791). With no comic to pick, the footer says to
 * make one first. */
export const episodePicker = ComposerDef.fragment((h, model: ComposerModel) => {
	const { choices, episodeOf } = h.props;
	return choices.length === 0
		? null
		: Select(h, {
				key: 'episode-comic',
				props: {
					open: model.episodePickerOpen,
					items: choices.map(({ id, title }) => ({ value: id, label: title })),
					value: episodeOf?.id ?? null,
				},
				onEmit: {
					RequestedOpen: () => ComposerMessage.OpenedEpisodePicker(),
					RequestedClose: () => ComposerMessage.ClosedEpisodePicker(),
					Picked: ({ value }) => ComposerMessage.PickedEpisodeComic({ id: String(value) }),
					Settled: () => undefined,
				},
				view: (select) =>
					h.div
						.class(styles.field)
						.children(
							select.label(h.div.class(styles.label)).children(m.charactersFrom()),
							select
								.trigger(h.button.class(kit.field).attr('type', 'button'))
								.children(
									episodeOf === null ? h.span.children(m.pickEpisodeComic()) : select.value(h.span),
								),
							select
								.positioner(h.div)
								.children(
									select
										.popup(h.div.class(surface.popup))
										.children(
											model.episodePickerOpen &&
												choices.map(({ id, title }) =>
													select
														.item({ element: h.div.class(kit.item), value: id })
														.children(select.itemText(h.div).children(title)),
												),
										),
								),
						),
			});
});

/** Every kind of comic as a tab, with its form. */
export const kinds = ComposerDef.fragment(
	(h, model: ComposerModel, initial: View.Part<string, [], never>) => {
		const { episodeOf } = h.props;
		// Opened from a comic it offers that comic's episode; else every kind, New episode last.
		const modes = modesOf(episodeOf !== null && !h.props.picking, h.reads.preferences.ai);
		const step = stepOf(model);
		return ModeTabs(h, {
			key: 'mode',
			props: { value: model.mode, tabs: modes.map(({ value }) => ({ value })) },
			onEmit: { Selected: ({ value }) => ComposerMessage.PickedMode({ mode: value }) },
			view: (parts) =>
				// The form stays as it is under the questions (#884).
				parts.root(h.div.class(styles.modes).attrs(step === null ? {} : { hidden: '' })).children(
					parts.list(h.div.class(styles.modeList).attr('aria-label', m.composerMode())).children(
						// Named by what it shows: the kind, and from the breakpoint its hint (WCAG 2.5.3).
						modes.map(({ value, label, hint }) =>
							parts
								.tab({ element: h.button.class(styles.mode), value })
								.children(
									h.span.children(label()),
									hint ? [' ', h.span.class(styles.modeHint).children(hint())] : null,
								),
						),
					),
					parts
						.panel({ element: h.div.class(styles.modePanel), value: model.mode })
						// A kids comic has its own short form (docs/v2/ux-proposal.md, "Kids mode"). It
						// stays mounted, hidden, under the other kinds, so what the child typed is kept
						// when switching kind (#792).
						?.children(
							model.mode === 'kids' ? null : form(h, model, initial),
							h.div
								.class(styles.kidsForm)
								.attrs(model.mode === 'kids' ? {} : { hidden: '' })
								.children(KidsComposer(h, { key: 'kids' })),
						),
				),
		});
	},
);
