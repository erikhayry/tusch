// The image files a comic refers to. The asset workflows and the sweep for unused pictures
// (#1100) both keep a file named here, so they share this one list.
import type { Comic, ResponsivePanelImage } from '#lib/types/comic.ts';

type Crops = { readonly head: { readonly src: string }; readonly full: { readonly src: string } };

/** The files of an image's variants. */
const variantFiles = (image: ResponsivePanelImage | undefined) =>
	[image?.portrait, image?.landscape].flatMap((variant) => (variant ? [variant.src] : []));

/** The files of a character's crops. */
const cropFiles = (crops: Crops | undefined) => (crops ? [crops.head.src, crops.full.src] : []);

/** Every image file one comic refers to. */
const assetIdsIn = (comic: Comic) => [
	...variantFiles(comic.cover),
	...variantFiles(comic.previousCover),
	...comic.panels.flatMap((panel) => [
		...variantFiles(panel.image),
		...variantFiles(panel.previousImage?.image),
	]),
	// `previous` is the one undo step of a crop fix; its files go with the image.
	...comic.characters.flatMap((character) =>
		character.images.flatMap((image) => [...cropFiles(image), ...cropFiles(image.previous)]),
	),
];

/** Every image file the comics refer to. */
export const assetIdsOf = (comics: ReadonlyArray<Comic>): Set<string> =>
	new Set(comics.flatMap(assetIdsIn));
