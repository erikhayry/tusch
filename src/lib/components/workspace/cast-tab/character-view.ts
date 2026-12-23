// A character: its look and its heads, as a card or the whole right panel.
import type { Dialog } from 'effect/ui/kit';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { StoredImage } from '../../stored-image/stored-image';
import { castTiles, lookParts } from '../cast';
import { CropPreview } from '../crop-preview';
import { EditLookForm } from '../edit-look';
import { hrefOf } from '../selection';
import castStyles from '../cast.module.css';
import textStyles from '../text.module.css';
import type { PartsOf } from '../../kit/parts';
import kit from '../../kit/controls.module.css';
import { type CastModel, CastTabDef, type Character } from './model';
import { NameRef, cropId } from './cast-updates';

const LOOK_LABELS = {
	age: m.lookAge,
	hair: m.lookHair,
	eyes: m.lookEyes,
	build: m.lookBuild,
	outfit: m.lookOutfit,
} as const;

/** One of a character's heads, which opens its crop, or a preview of a crop not stored yet. */
const thumb = CastTabDef.fragment(
	(
		h,
		model: CastModel,
		dialog: PartsOf<typeof Dialog>,
		character: Character,
		tile: ReturnType<typeof castTiles>[number],
	) => {
		const { comic, layout } = h.props;

		const label = h.span
			.class(castStyles.castTileLabel)
			.attr('aria-hidden', 'true')
			.children(
				// The right panel numbers every thumbnail, as its panel is not beside it, and
				// still says which are previews (REQ-472-3, #807).
				tile._tag === 'Preview'
					? layout === 'one'
						? m.panelPreview({ number: tile.number })
						: m.cropPreview()
					: m.panelNumber({ number: tile.number }),
			);
		return tile._tag === 'Stored'
			? dialog
					.trigger(
						h.button.class(castStyles.castTile).attrs({
							id: cropId(tile.imageId),
							type: 'button',
							'aria-label': m.castHeadIn({ name: character.name, number: tile.number }),
						}),
					)
					.children(
						StoredImage(h, {
							key: tile.head.src,
							props: {
								src: tile.head.src,
								alt: '',
								width: tile.head.width,
								height: tile.head.height,
							},
						}),
						label,
					)
			: h.a
					.class(castStyles.castTilePreview)
					.attrs({
						href: hrefOf(comic.id, { _tag: 'Panel', panelId: tile.panelId }),
						'aria-label': m.castPreviewIn({ name: character.name, number: tile.number }),
					})
					.children(
						CropPreview(h, {
							key: `${tile.src}-${character.id}`,
							props: { src: tile.src, ...tile.box },
						}),
						label,
					);
	},
);

/** A character's look, in the user's words or in the AI's parts. */
const lookOf = CastTabDef.fragment((h, character: Character) => {
	const look = lookParts(character);
	return character.look !== undefined
		? h.p.class(castStyles.look).children(character.look)
		: look.length > 0
			? h.dl
					.class(castStyles.lookParts)
					.children(
						look.map(({ key, value }) =>
							h.div.key(key).children(h.dt.children(LOOK_LABELS[key]()), h.dd.children(value)),
						),
					)
			: null;
});

/** A character's heads, one per panel it is in. */
const tilesView = CastTabDef.fragment(
	(
		h,
		model: CastModel,
		dialog: PartsOf<typeof Dialog>,
		character: Character,
		headingId: string,
	) => {
		const tiles = castTiles(h.props.comic, character);
		return tiles.length === 0
			? h.p.class(textStyles.hint).children(m.noImagesYet())
			: h.ul
					.class(castStyles.castTiles)
					.attr('aria-labelledby', headingId)
					.children(
						tiles.map((tile) =>
							h.li.key(tile.panelId).children(thumb(h, model, dialog, character, tile)),
						),
					);
	},
);

/** The chosen character in the right panel: its name, look, panels and a new episode. */
export const one = CastTabDef.fragment(
	(h, model: CastModel, dialog: PartsOf<typeof Dialog>, character: Character) => {
		const { comic } = h.props;

		const headingId = `cast-${character.id}`;
		return h.div
			.key(character.id)
			.class(castStyles.castOne)
			.children(
				h.h2
					.class(textStyles.heading)
					.ref(NameRef.at(character.id))
					.attrs({ id: headingId, tabindex: '-1' })
					.children(character.name),
				h.h3.class(textStyles.subheading).children(m.characterLook()),
				lookOf(h, character),
				EditLookForm(h, {
					key: `look-${character.id}`,
					props: { comicId: comic.id, character },
				}),
				tilesView(h, model, dialog, character, headingId),
				h.a
					.class(kit.button)
					.attr('href', AppRoute.Composer.href({ search: { episodeOf: comic.id } }))
					.children(m.newEpisodeWithCast()),
			);
	},
);

/** A character's card in the list a phone shows. */
export const card = CastTabDef.fragment(
	(h, model: CastModel, dialog: PartsOf<typeof Dialog>, character: Character) => {
		const { comic, currentId } = h.props;

		const tiles = castTiles(comic, character);
		const headingId = `cast-${character.id}`;
		return h.li
			.key(character.id)
			.class(castStyles.castCard)
			.attrs(currentId === character.id ? { 'aria-current': 'true' } : {})
			.children(
				// Focusable in code only: focus lands here when its last thumbnail goes. An h2: the
				// Cast tab comes right after the comic's h1, in the left panel (#794).
				h.h2
					.class(castStyles.castName)
					.ref(NameRef.at(character.id))
					.attrs({ id: headingId, tabindex: '-1' })
					.children(character.name),
				h.p
					.class(textStyles.castCount)
					.children(
						tiles.length === 1
							? m.appearsInOne()
							: m.appearsInMany({ count: String(tiles.length) }),
					),
				lookOf(h, character),
				EditLookForm(h, {
					key: `look-${character.id}`,
					props: { comicId: comic.id, character },
				}),
				tilesView(h, model, dialog, character, headingId),
			);
	},
);
