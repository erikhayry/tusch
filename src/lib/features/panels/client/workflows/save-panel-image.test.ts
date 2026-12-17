import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref, Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { CropError, ImageCrop } from '#lib/client/crop.ts';
import { Ids } from '#lib/client/ids.ts';
import { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import {
	ComicPersistence,
	ComicStorageError,
} from '#lib/features/comics/client/comic-persistence.ts';
import type { Comic, ResponsivePanelImage } from '#lib/types/comic.ts';
import { savePanelImage } from './save-panel-image';

const PICTURE = 'UklGRg=='; // "RIFF" in base64: any bytes will do for the store.

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

// The example without its bundled images, as a comic made in this browser starts.
const comic: Comic = {
	...(example as Comic),
	panels: (example as Comic).panels.map((panel) => Struct.omit(panel, ['image'])),
};
const [hero, friend] = comic.characters;
const panelId = comic.panels[0]?.id ?? '';
const box = { x: 1, y: 2, width: 10.4, height: 0.2 };

/** An image the server made, with both characters' boxes in its portrait variant. */
const made: ResponsivePanelImage = {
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
function setup(options: { failWrites?: boolean; failCrop?: boolean; stored?: Comic } = {}) {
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

const files = Effect.flatMap(AssetStore, (store) => store.list);

describe('saving a panel image (REQ-015, REQ-025)', () => {
	it.effect('stores the image and a head and body crop of each character, in one write', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const stored = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, made, []);
				return yield* files;
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			const panel = after?.panels[0];
			// One variant and two crops for each of the two characters.
			assert.strictEqual(stored.length, 5);
			assert.isTrue(stored.includes(panel?.image?.portrait?.src ?? ''));
			assert.strictEqual(panel?.imageCropIds?.length, 2);
			const crop = after?.characters[0]?.images[0];
			assert.strictEqual(crop?.panelId, panelId);
			// Whole pixels, at least one high.
			assert.deepStrictEqual([crop?.head.width, crop?.head.height], [10, 1]);
		}),
	);

	it.effect('a new image keeps the last one to restore, and drops the one before it', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const left = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* savePanelImage(comic.id, panelId, made, []);
				return yield* files;
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			const panel = after?.panels[0];
			// The newest and the previous image, each with four crops; the first is gone.
			assert.strictEqual(left.length, 10);
			assert.strictEqual(panel?.previousImage?.cropIds.length, 2);
			assert.strictEqual(after?.characters[0]?.images.length, 2);
		}),
	);

	it.effect('deletes every file it stored when the write fails', () =>
		Effect.gen(function* () {
			const { layer } = yield* setup({ failWrites: true });
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(savePanelImage(comic.id, panelId, made, []));
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.deepStrictEqual(left, []);
		}),
	);

	it.effect('a crop the browser can\u2019t draw keeps nothing', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup({ failCrop: true });
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(savePanelImage(comic.id, panelId, made, []));
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'CropError');
			assert.deepStrictEqual(left, []);
			assert.deepStrictEqual(yield* Ref.get(saved), [comic]);
		}),
	);

	it.effect(
		'a changed look is kept for later images, but not in a comic the user wrote (REQ-412-2)',
		() =>
			Effect.gen(function* () {
				const description = hero?.description;
				if (!description) {
					return assert.fail('the example needs a described character');
				}
				const look = {
					id: hero?.id ?? '',
					description: { ...description, height: 'very tall' },
				};
				for (const written of [false, true]) {
					const { saved, layer } = yield* setup({
						stored: { ...comic, ...(written && { written: true as const }) },
					});
					yield* savePanelImage(comic.id, panelId, made, [look]).pipe(Effect.provide(layer));
					const [after] = yield* Ref.get(saved);
					assert.strictEqual(
						after?.characters[0]?.description?.height,
						written ? description.height : 'very tall',
					);
				}
			}),
	);

	it.effect('a panel that is gone fails with its tag and stores nothing', () =>
		Effect.gen(function* () {
			const { layer } = yield* setup();
			const { error, left } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(savePanelImage(comic.id, 'gone', made, []));
				return { error, left: yield* files };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'PanelNotFoundError');
			assert.deepStrictEqual(left, []);
		}),
	);
});
