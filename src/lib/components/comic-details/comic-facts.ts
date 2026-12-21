import { Schema } from 'effect';
import { UiSchema, type View } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Collapsible } from 'effect/ui/kit';
import { Lock } from 'lucide';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import { styleName } from '../comic-styles/comic-styles';
import { icon } from '../icon/icon';
import { SEASONS, TIMES } from '../workspace/setting';
import styles from './comic-details.module.css';
import kit from '../kit/controls.module.css';

/** "3 panels · 3 characters", leaving out the characters when there are none (REQ-297-1). */
export const countsOf = (comic: Pick<Comic, 'panels' | 'characters'>) => {
	const panels = comic.panels.length;
	const characters = comic.characters.length;
	const parts = [panels === 1 ? m.panelCountOne() : m.panelCountMany({ count: panels })];
	if (characters > 0) {
		parts.push(
			characters === 1 ? m.characterCountOne() : m.characterCountMany({ count: characters }),
		);
	}
	return parts.join(' · ');
};

type Setting = NonNullable<Comic['setting']>;

/** Where and when the comic is set: its years and places. */
const placeText = (setting: Setting) =>
	[...setting.years.map(String), ...setting.locations].join(', ');

/** Its times of day and its seasons, each under its own name (REQ-495-3). */
const timesText = (setting: Setting) => setting.timeOfDays.map((time) => TIMES[time]()).join(', ');
const seasonsText = (setting: Setting) =>
	setting.seasons.map((season) => SEASONS[season]()).join(', ');

const ComicFactsMessage = UiSchema.TaggedEnum({ ToggledRaw: { open: Schema.Boolean } });
type ComicFactsMessage = typeof ComicFactsMessage.Type;

/**
 * What was fixed when the comic was made, each with a lock (REQ-372-4, REQ-105-1): its style,
 * source, story, instructions and setting, then its counts (REQ-297-1) and its raw data as
 * JSON (REQ-027). Facts the comic doesn't have are left out.
 */
export const ComicFacts = Html.component({
	name: 'ComicFacts',
	props: Schema.Struct({ comic: ComicSchema }),
	model: Schema.Struct({ rawOpen: Schema.Boolean }),
	message: ComicFactsMessage,
}).make({
	init: () => ({ rawOpen: false }),
	update: {
		ToggledRaw: ($, { open }) => $.evolve({ rawOpen: () => open }),
	},
	view: (h, model) => {
		const comic = h.props.comic;
		/** Each part of the setting the comic has, as a fact; an empty one is left out. */
		const settingFacts = (setting: Setting | undefined) =>
			setting === undefined
				? []
				: [
						['setting', m.setting(), placeText(setting)] as const,
						['times', m.timeOfDay(), timesText(setting)] as const,
						['seasons', m.seasons(), seasonsText(setting)] as const,
					]
						.filter(([, , value]) => value !== '')
						.map(([key, label, value]) => fact(key, label, value));
		const fact = (key: string, label: string, ...value: View.Children<ComicFactsMessage, never>) =>
			h.div
				.key(key)
				.class(styles.fact)
				.children(
					h.dt
						.class(styles.term)
						.children(h.span.class(styles.lock).children(icon(h, Lock)), label),
					h.dd.children(...value),
				);
		const facts = [
			fact(
				'style',
				m.detailsStyle(),
				styleName(comic.style),
				comic.customStyle === undefined
					? null
					: h.span.class(styles.detail).children(comic.customStyle),
			),
			comic.source === undefined
				? null
				: fact(
						'source',
						m.source(),
						h.a
							.class(styles.link)
							.attrs({ href: comic.source, target: '_blank', rel: 'noopener noreferrer' })
							.children(comic.source),
					),
			comic.story === undefined || comic.story === ''
				? null
				: fact('story', m.detailsStory(), h.span.class(styles.long).children(comic.story)),
			comic.instructions === undefined || comic.instructions === ''
				? null
				: fact('instructions', m.detailsInstructions(), comic.instructions),
			...settingFacts(comic.setting),
		];
		return h.div.class(styles.facts).children(
			h.section
				.attr('aria-labelledby', 'comic-facts')
				.children(
					h.h3.class(styles.heading).attr('id', 'comic-facts').children(m.readOnly()),
					h.p.class(styles.hint).children(m.setWhenMade()),
					h.dl.class(styles.list).children(facts),
					h.p.class(styles.hint).children(countsOf(comic)),
				),
			Collapsible(h, {
				props: { open: model.rawOpen },
				onEmit: {
					Toggled: ({ open }) => ComicFactsMessage.ToggledRaw({ open }),
					Settled: () => undefined,
				},
				view: (parts) =>
					parts
						.root(h.div)
						.children(
							parts.trigger(h.button.class(kit.button)).children(m.viewRawData()),
							parts.panel(h.pre.class(styles.raw))?.children(JSON.stringify(comic, null, 2)),
						),
			}),
		);
	},
});
