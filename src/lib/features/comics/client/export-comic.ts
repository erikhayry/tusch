// "Back up or move to another browser": the comic's data as one .json file, every image in it
// (REQ-90). A file the browser lost is left out, so the rest still exports (REQ-90-3).
import { Effect, Layer, Option, Schema, Struct } from 'effect';
import { Command } from 'effect/ui';
import { HtmlFiles } from 'effect/ui/html';
import {
	COMIC_FILE_FORMAT,
	COMIC_FILE_VERSION,
} from '#lib/features/comics/contracts/comic-file.ts';
import {
	ComicSchema,
	type CharacterImage,
	type Comic,
	type Panel,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { EmbeddedComic } from './embedded-comic';
import { fileNameOf } from './file-name';

type Crops = Pick<CharacterImage, 'head' | 'full'>;
type DataUrl = (src: string) => Effect.Effect<Option.Option<string>>;

/** The comic with every image it keeps as a data URL, and without the ones whose file is lost. */
export const comicData = Effect.fn('comicData')(function* (comic: Comic, dataUrl: DataUrl) {
	const variant = <V extends { readonly src: string }>(asset: V | undefined) =>
		asset === undefined
			? Effect.succeed(undefined)
			: Effect.map(dataUrl(asset.src), (src) =>
					Option.isSome(src) ? { ...asset, src: src.value } : undefined,
				);

	/** A picture keeps the variants that are there; with none left, it is left out. */
	const picture = (image: ResponsivePanelImage | undefined) =>
		image === undefined
			? Effect.succeed(undefined)
			: Effect.map(
					Effect.all([variant(image.portrait), variant(image.landscape)]),
					([portrait, landscape]): ResponsivePanelImage | undefined =>
						portrait === undefined && landscape === undefined
							? undefined
							: {
									alt: image.alt,
									...(portrait && { portrait }),
									...(landscape && { landscape }),
								},
				);

	/** A head crop and its full crop go together: one without the other can't be shown. */
	const crops = (pair: Crops) =>
		Effect.map(Effect.all([variant(pair.head), variant(pair.full)]), ([head, full]) =>
			head && full ? { head, full } : undefined,
		);

	const characterImage = (image: CharacterImage) =>
		Effect.gen(function* () {
			const current = yield* crops(image);
			if (current === undefined) {
				return undefined;
			}
			const previous = image.previous ? yield* crops(image.previous) : undefined;
			const rest = Struct.omit(image, ['previous']);
			return { ...rest, ...current, ...(previous && { previous }) } satisfies CharacterImage;
		});

	const panel = (item: Panel) =>
		Effect.gen(function* () {
			const image = yield* picture(item.image);
			const previous = item.previousImage ? yield* picture(item.previousImage.image) : undefined;
			const rest = Struct.omit(item, ['image', 'previousImage']);
			return {
				...rest,
				...(image && { image }),
				...(previous &&
					item.previousImage && {
						previousImage: { ...item.previousImage, image: previous },
					}),
			} satisfies Panel;
		});

	const cover = yield* picture(comic.cover);
	const previousCover = yield* picture(comic.previousCover);
	const panels = yield* Effect.forEach(comic.panels, panel);
	const characters = yield* Effect.forEach(comic.characters, (character) =>
		Effect.map(Effect.forEach(character.images, characterImage), (images) => ({
			...character,
			images: images.filter((image) => image !== undefined),
		})),
	);
	const rest = Struct.omit(comic, ['cover', 'previousCover']);
	const data: Comic = {
		...rest,
		...(cover && { cover }),
		...(previousCover && { previousCover }),
		panels,
		characters,
	};
	return { format: COMIC_FILE_FORMAT, version: COMIC_FILE_VERSION, comic: data };
});

/** Saves the comic's data as one .json file, named like the .html download (REQ-90-1). */
export class ExportComic extends Command.Service<ExportComic>()('tusch/comics/ExportComic', {
	args: { title: Schema.String, comic: ComicSchema },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const embedded = yield* EmbeddedComic;
			return ({ title, comic }) =>
				Effect.gen(function* () {
					const data = yield* comicData(comic, embedded.dataUrl);
					yield* HtmlFiles.download(
						new File([JSON.stringify(data)], fileNameOf(title, 'json'), {
							type: 'application/json',
						}),
					);
				});
		}),
	).pipe(Layer.provide(EmbeddedComic.layer));
}
