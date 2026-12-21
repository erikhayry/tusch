// The cast in the left panel from 48em (#807): a row per character, with a picture of its face,
// its name and how many panels it is in. Choosing one shows it in the right panel.
import { Html } from 'effect/ui/html';
import { Avatar } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import type { Character, Comic } from '#lib/types/comic.ts';
import { StoredImage } from '../stored-image/stored-image';
import { castTiles, type CastTile } from './cast';
import { CropPreview } from './crop-preview';
import { hrefOf } from './selection';
import styles from './workspace.module.css';

/** A name's initials, at most two, for a character with no face to show. */
export const initialsOf = (name: string) =>
	name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => [...word][0]?.toUpperCase() ?? '')
		.join('');

/**
 * The face in a row: the first head crop, or one cut from a panel image, inside a Kit Avatar.
 * The Avatar's own image takes a URL, but the crops are files in OPFS, which StoredImage and
 * CropPreview draw; the Avatar gives the frame and the initials when there is no face.
 * Hidden from screen readers: the name beside it says who it is.
 */
const face = <M>(h: Html.H<M>, character: Character, tile: CastTile | undefined) =>
	Avatar(h, {
		key: `face-${character.id}`,
		props: {},
		view: (avatar) =>
			avatar.root(h.span.class(styles.castFace).attr('aria-hidden', 'true')).children(
				tile === undefined
					? avatar.fallback(h.span)?.children(initialsOf(character.name))
					: tile._tag === 'Stored'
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
			),
	});

/** Each character as a link to its address, the chosen one marked as current. */
export const castRows = <M>(h: Html.H<M>, comic: Comic, currentId: string | null) =>
	comic.characters.length === 0
		? h.p.class(styles.hint).children(m.noCharacters())
		: h.ul.class(styles.castRows).children(
				comic.characters.map((character) => {
					const tiles = castTiles(comic, character);
					return h.li.key(character.id).children(
						h.a
							.class(styles.castRow)
							.attrs({
								href: hrefOf(comic.id, { _tag: 'Character', characterId: character.id }),
								...(currentId === character.id ? { 'aria-current': 'page' } : {}),
							})
							.children(
								face(h, character, tiles[0]),
								h.span.class(styles.castRowName).children(character.name),
								h.span
									.class(styles.castCount)
									.children(
										tiles.length === 1
											? m.appearsInOne()
											: m.appearsInMany({ count: String(tiles.length) }),
									),
							),
					);
				}),
			);
