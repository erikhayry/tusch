import type { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../stored-image/stored-image';
import { castTiles, lookParts } from './cast';
import { CropPreview } from './crop-preview';
import { hrefOf } from './selection';
import styles from './workspace.module.css';

const LOOK_LABELS = {
	age: m.lookAge,
	hair: m.lookHair,
	eyes: m.lookEyes,
	build: m.lookBuild,
	outfit: m.lookOutfit,
} as const;

/**
 * The Cast tab (docs/v2/ux-proposal.md, "Cast"): a card per character with its name, how many
 * panels it is in, its look, and a thumbnail for each of those panels that opens the panel
 * (REQ-472-1, REQ-297-3). A crop never stored is a preview with a dashed border (REQ-472-3).
 */
export const castTab = <M>(h: Html.H<M>, comic: Comic, currentId: string | null) =>
	comic.characters.length === 0
		? h.p.class(styles.hint).children(m.noCharacters())
		: h.ul.class(styles.castCards).children(
				comic.characters.map((character) => {
					const tiles = castTiles(comic, character);
					const look = lookParts(character);
					const headingId = `cast-${character.id}`;
					return h.li
						.key(character.id)
						.class(styles.castCard)
						.attrs(currentId === character.id ? { 'aria-current': 'true' } : {})
						.children(
							h.h3.class(styles.castName).attr('id', headingId).children(character.name),
							h.p
								.class(styles.castCount)
								.children(
									tiles.length === 1
										? m.appearsInOne()
										: m.appearsInMany({ count: String(tiles.length) }),
								),
							character.look !== undefined
								? h.p.class(styles.look).children(character.look)
								: look.length > 0
									? h.dl
											.class(styles.lookParts)
											.children(
												look.map(({ key, value }) =>
													h.div
														.key(key)
														.children(h.dt.children(LOOK_LABELS[key]()), h.dd.children(value)),
												),
											)
									: null,
							tiles.length === 0
								? null
								: h.ul
										.class(styles.castTiles)
										.attr('aria-labelledby', headingId)
										.children(
											tiles.map((tile) =>
												h.li.key(tile.panelId).children(
													h.a
														.class(
															tile._tag === 'Preview' ? styles.castTilePreview : styles.castTile,
														)
														.attrs({
															href: hrefOf(comic.id, { _tag: 'Panel', panelId: tile.panelId }),
															'aria-label':
																tile._tag === 'Preview'
																	? m.castPreviewIn({ name: character.name, number: tile.number })
																	: m.castHeadIn({ name: character.name, number: tile.number }),
														})
														.children(
															tile._tag === 'Stored'
																? StoredImage(h, {
																		key: tile.head.src,
																		props: {
																			src: tile.head.src,
																			alt: '',
																			width: tile.head.width,
																			height: tile.head.height,
																		},
																	})
																: CropPreview(h, {
																		key: `${tile.src}-${character.id}`,
																		props: { src: tile.src, ...tile.box },
																	}),
															h.span
																.class(styles.castTileLabel)
																.attr('aria-hidden', 'true')
																.children(
																	tile._tag === 'Preview'
																		? m.cropPreview()
																		: m.panelNumber({ number: tile.number }),
																),
														),
												),
											),
										),
						);
				}),
			);
