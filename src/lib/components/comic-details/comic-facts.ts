import { Schema } from 'effect';
import { UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Collapsible } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import { styleName } from '../comic-styles/comic-styles';
import { SEASONS, TIMES } from '../workspace/setting';
import styles from './comic-details.module.css';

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

/** The comic's setting in words: its years, places, times of day and seasons. */
const settingText = (setting: NonNullable<Comic['setting']>) =>
	[
		...setting.years.map(String),
		...setting.locations,
		...setting.timeOfDays.map((time) => TIMES[time]()),
		...setting.seasons.map((season) => SEASONS[season]()),
	].join(', ');

// A closed padlock, in the text's colour; the "Read only" heading names it for a screen reader.
const lock = <M>(h: Html.H<M>) =>
	h.svg
		.class(styles.lock)
		.attrs({
			viewBox: '0 0 24 24',
			fill: 'none',
			stroke: 'currentColor',
			'stroke-width': '2',
			'stroke-linecap': 'round',
			'stroke-linejoin': 'round',
			'aria-hidden': 'true',
		})
		.children(h.path.attr('d', 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4'));

const ComicFactsMessage = UiSchema.TaggedEnum({ ToggledRaw: { open: Schema.Boolean } });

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
		const fact = (key: string, label: string, value: ReturnType<typeof h.dd.children>) =>
			h.div
				.key(key)
				.class(styles.fact)
				.children(h.dt.class(styles.term).children(lock(h), label), value);
		const facts = [
			fact(
				'style',
				m.detailsStyle(),
				h.dd.children(
					styleName(comic.style),
					comic.customStyle === undefined
						? null
						: h.span.class(styles.detail).children(comic.customStyle),
				),
			),
			comic.source === undefined
				? null
				: fact(
						'source',
						m.source(),
						h.dd.children(
							h.a
								.class(styles.link)
								.attrs({ href: comic.source, target: '_blank', rel: 'noopener noreferrer' })
								.children(comic.source),
						),
					),
			comic.story === undefined || comic.story === ''
				? null
				: fact('story', m.detailsStory(), h.dd.class(styles.long).children(comic.story)),
			comic.instructions === undefined || comic.instructions === ''
				? null
				: fact('instructions', m.detailsInstructions(), h.dd.children(comic.instructions)),
			comic.setting === undefined
				? null
				: fact('setting', m.setting(), h.dd.children(settingText(comic.setting))),
		];
		return h.div.class(styles.facts).children(
			h.section
				.attr('aria-labelledby', 'comic-facts')
				.children(
					h.h3.class(styles.heading).attr('id', 'comic-facts').children(m.readOnly()),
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
							parts.trigger(h.button.class(styles.small)).children(m.viewRawData()),
							parts.panel(h.pre.class(styles.raw))?.children(JSON.stringify(comic, null, 2)),
						),
			}),
		);
	},
});
