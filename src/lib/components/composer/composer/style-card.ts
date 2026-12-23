// A style to pick: its picture, its name and a line on it.
import { Menu, type RadioGroup } from 'effect/ui/kit';
import type { SavedStyle } from '#lib/features/comics/contracts/saved-style.ts';
import { m } from '#lib/paraglide/messages.js';
import { StoredImage } from '../../stored-image/stored-image';
import styles from '../style-cards.module.css';
import kit from '../../kit/controls.module.css';
import surface from '../../kit/surfaces.module.css';
import { ComposerDef, type ComposerModel } from './model';
import { StyleCard, StyleMenuButton } from './style-updates';
import { ComposerMessage } from './messages';

const STYLE_ACTIONS = [{ value: 'delete', label: () => m.deleteStyle() }] as const;

/** A card's picture: a bundled example, or a stored or generated one, or none yet. */
type CardPicture =
	{ readonly bundled: string } | { readonly key: string; readonly src: string | null };

/** The style RadioGroup's parts, as its view is given them. */
type StyleGroup = Parameters<NonNullable<Parameters<typeof RadioGroup>[1]['view']>>[0];

/** A 4:3 picture, or the empty frame where one would be; a screen reader skips both (REQ-344-2). */
const stylePicture = ComposerDef.fragment((h, key: string, src: string | null) => {
	return src === null
		? h.span.class(styles.emptyFrame).attr('aria-hidden', 'true')
		: h.span.class(styles.pictureFrame).children(
				StoredImage(h, {
					key: `picture-${key}`,
					props: { src, alt: '', width: 1536, height: 1024 },
				}),
			);
});

/** A style: its picture, its name and a line on it. */
export const styleCard = ComposerDef.fragment(
	(
		h,
		group: StyleGroup,
		card: { value: string; name: string; description: string; picture: CardPicture },
	) => {
		return group
			.radio({
				element: h.button
					.class(styles.styleCard)
					.key(card.value)
					.ref(StyleCard.at(card.value))
					// Named by the style alone; its description describes it (REQ-344-1).
					.attrs({
						'aria-labelledby': `style-${card.value}-name`,
						'aria-describedby': `style-${card.value}-description`,
					}),
				value: card.value,
			})
			.children(
				'bundled' in card.picture
					? h.img.class(styles.stylePicture).attrs({
							src: card.picture.bundled,
							alt: '',
							loading: 'lazy',
							width: '400',
							height: '300',
						})
					: stylePicture(h, card.picture.key, card.picture.src),
				h.span.class(styles.styleName).children(
					group.indicator({
						element: h.span.class(styles.indicator),
						value: card.value,
						keepMounted: true,
					}),
					h.span.attr('id', `style-${card.value}-name`).children(card.name),
				),
				h.span
					.class(styles.styleDescription)
					.attr('id', `style-${card.value}-description`)
					.children(card.description),
			);
	},
);

/** A saved style's card, with its menu beside it: Delete style asks first (REQ-604-4). */
export const savedCard = ComposerDef.fragment(
	(h, model: ComposerModel, group: StyleGroup, style: SavedStyle) => {
		return h.div
			.key(`saved-${style.id}`)
			.class(styles.savedCard)
			.children(
				styleCard(h, group, {
					value: style.id,
					name: style.name,
					description: style.description,
					picture: { key: style.id, src: style.picture ?? null },
				}),
				Menu(h, {
					key: `style-menu-${style.id}`,
					props: {
						open: model.styleMenuFor === style.id,
						items: STYLE_ACTIONS.map(({ value, label }) => ({ value, label: label() })),
					},
					onEmit: {
						RequestedOpen: () => ComposerMessage.OpenedStyleMenu({ id: style.id }),
						RequestedClose: () => ComposerMessage.ClosedStyleMenu(),
						Picked: ({ value }) =>
							ComposerMessage.PickedStyleAction({ id: style.id, action: value }),
						Highlighted: () => undefined,
						RequestedQuery: () => undefined,
						Settled: () => undefined,
					},
					view: (parts) =>
						h.div.class(styles.styleMenu).children(
							parts
								.trigger({
									element: h.button.class(kit.button).ref(StyleMenuButton.at(style.id)),
								})
								.attr('aria-label', m.moreForStyle({ name: style.name }))
								.children(m.more()),
							parts
								.positioner(h.div.class(styles.positioner))
								.children(
									parts
										.popup(h.div.class(surface.popup))
										.children(
											STYLE_ACTIONS.map(({ value, label }) =>
												parts.item({ element: h.div.class(kit.item), value }).children(label()),
											),
										),
								),
						),
				}),
			);
	},
);
