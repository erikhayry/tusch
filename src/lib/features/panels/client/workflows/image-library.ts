// For the image workflows' tests: a library with one comic, and an image the server made.
import { Effect, Layer, Ref, Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { CropError, ImageCrop } from '#lib/client/crop.ts';
import { Ids } from '#lib/client/ids.ts';
import { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import {
	ComicPersistence,
	ComicStorageError,
} from '#lib/features/comics/client/comic-persistence.ts';
import type { Comic, ResponsivePanelImage } from '#lib/types/comic.ts';

export const PICTURE = 'UklGRg=='; // "RIFF" in base64: any bytes will do for the store.

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

// The example without its bundled images, as a comic made in this browser starts.
export const comic: Comic = {
	...(example as Comic),
	panels: (example as Comic).panels.map((panel) => Struct.omit(panel, ['image'])),
};
export const [hero, friend] = comic.characters;
export const panelId = comic.panels[0]?.id ?? '';
const box = { x: 1, y: 2, width: 10.4, height: 0.2 };

/** An image the server made, with both characters' boxes in its portrait variant. */
export const made: ResponsivePanelImage = {
	alt: 'A fox',
	portrait: {
		src: PICTURE,
		width: 1024,
		height: 1536,
		characters: [hero, friend].map((character) => ({
			id: character?.id ?? '',
			head: box,
			full: box,
		})),
	},
};

/** A library with `comic`, whose writes are kept in `saved`, or fail; ids count up. */
export function setup(
	options: {
		failWrites?: boolean;
		failCrop?: boolean;
		stored?: Comic;
		/** The size of the picture `fit` reads; it scales it as the browser would. */
		picture?: { width: number; height: number };
	} = {},
) {
	return Effect.gen(function* () {
		const saved = yield* Ref.make<ReadonlyArray<Comic>>([options.stored ?? comic]);
		const counter = yield* Ref.make(0);
		const persistence = Layer.succeed(
			ComicPersistence,
			ComicPersistence.of({
				load: Ref.get(saved),
				save: (comics) =>
					options.failWrites
						? Effect.fail(new ComicStorageError({ operation: 'write' }))
						: Ref.set(saved, comics),
			}),
		);
		const ids = Layer.succeed(
			Ids,
			Ids.of({
				next: Effect.map(
					Ref.updateAndGet(counter, (n) => n + 1),
					(n) => `id-${n}`,
				),
			}),
		);
		const crop = Layer.succeed(
			ImageCrop,
			ImageCrop.of({
				crop: (source) =>
					options.failCrop ? Effect.fail(new CropError()) : Effect.succeed(source),
				fit: (source, limitFor) => {
					const size = options.picture;
					if (options.failCrop || size === undefined) {
						return Effect.fail(new CropError());
					}
					const limit = limitFor(size);
					const scale = Math.min(1, limit.width / size.width, limit.height / size.height);
					return Effect.succeed({
						blob: source,
						width: Math.round(size.width * scale),
						height: Math.round(size.height * scale),
					});
				},
			}),
		);
		const layer = Layer.mergeAll(
			AssetStore.layerMemory.pipe(Layer.provide(ids)),
			ComicRepository.layer.pipe(Layer.provide(persistence)),
			crop,
			ids,
		);
		return { saved, layer };
	});
}

export const files = Effect.flatMap(AssetStore, (store) => store.list);

/** The same picture as a landscape variant. */
export const wide = {
	...(made.portrait as NonNullable<ResponsivePanelImage['portrait']>),
	width: 1536,
	height: 1024,
};
/** Both variants, as a "Portrait and landscape" comic gets them. */
export const both: ResponsivePanelImage = { ...made, landscape: wide };

export const cropsOf = (after: Comic | undefined) =>
	(after?.characters ?? []).flatMap(({ images }) => images.map(({ id }) => id));
