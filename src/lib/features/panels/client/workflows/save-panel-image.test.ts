import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref, Result, Struct } from 'effect';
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
import { type Comic, landscapeOutOfDate, type ResponsivePanelImage } from '#lib/types/comic.ts';
import {
	removePanelImageFiles,
	removePanelVariant,
	restorePreviousImage,
	savePanelImage,
	savePanelVariant,
} from './save-panel-image';
import { uploadPanelImage } from './upload-panel-image';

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
function setup(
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

/** The same picture as a landscape variant. */
const wide = {
	...(made.portrait as NonNullable<ResponsivePanelImage['portrait']>),
	width: 1536,
	height: 1024,
};
const landscape: ResponsivePanelImage = { alt: 'A fox, wide', landscape: wide };
/** Both variants, as a "Portrait and landscape" comic gets them. */
const both: ResponsivePanelImage = { ...made, landscape: wide };

const cropsOf = (after: Comic | undefined) =>
	(after?.characters ?? []).flatMap(({ images }) => images.map(({ id }) => id));

describe('the variants of a panel image (REQ-279)', () => {
	it.effect(
		'a missing landscape image is added, and the portrait one and its crops stay (REQ-279-1)',
		() =>
			Effect.gen(function* () {
				const { saved, layer } = yield* setup();
				const left = yield* Effect.gen(function* () {
					yield* savePanelImage(comic.id, panelId, made, []);
					const [before] = yield* Ref.get(saved);
					yield* savePanelVariant(comic.id, panelId, 'landscape', landscape);
					return { before, files: yield* files };
				}).pipe(Effect.provide(layer));
				const [after] = yield* Ref.get(saved);
				const panel = after?.panels[0];
				const earlier = left.before?.panels[0];
				assert.strictEqual(panel?.image?.portrait?.src, earlier?.image?.portrait?.src);
				assert.isDefined(panel?.image?.landscape);
				assert.strictEqual(panel?.image?.alt, 'A fox');
				assert.deepStrictEqual(panel?.imageCropIds, earlier?.imageCropIds);
				assert.deepStrictEqual(cropsOf(after), cropsOf(left.before));
				// Nothing becomes a step of undo.
				assert.isUndefined(panel?.previousImage);
				assert.strictEqual(left.files.length, 6);
			}),
	);

	it.effect('a missing portrait image is added, and the crops come from it (REQ-279-3)', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const left = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, landscape, []);
				const [before] = yield* Ref.get(saved);
				yield* savePanelVariant(comic.id, panelId, 'portrait', made);
				return { before, files: yield* files };
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			const oldCrops = cropsOf(left.before);
			assert.strictEqual(
				after?.panels[0]?.image?.landscape?.src,
				left.before?.panels[0]?.image?.landscape?.src,
			);
			assert.strictEqual(cropsOf(after).length, 2);
			assert.isTrue(cropsOf(after).every((id) => !oldCrops.includes(id)));
			// Two variants and two crops of each character: the old crop files are gone.
			assert.strictEqual(left.files.length, 6);
		}),
	);

	it.effect(
		'removing the portrait image deletes its file and crops from the landscape one (REQ-279-2, REQ-279-3)',
		() =>
			Effect.gen(function* () {
				const { saved, layer } = yield* setup();
				const left = yield* Effect.gen(function* () {
					yield* savePanelImage(comic.id, panelId, both, []);
					const [before] = yield* Ref.get(saved);
					yield* removePanelVariant(comic.id, panelId, 'portrait');
					return { before, files: yield* files };
				}).pipe(Effect.provide(layer));
				const [after] = yield* Ref.get(saved);
				const panel = after?.panels[0];
				assert.isUndefined(panel?.image?.portrait);
				assert.strictEqual(
					panel?.image?.landscape?.src,
					left.before?.panels[0]?.image?.landscape?.src,
				);
				assert.isFalse(left.files.includes(left.before?.panels[0]?.image?.portrait?.src ?? ''));
				assert.isTrue(cropsOf(after).every((id) => !cropsOf(left.before).includes(id)));
				assert.isUndefined(panel?.previousImage);
				assert.strictEqual(left.files.length, 5);
			}),
	);

	it.effect(
		'removing the landscape image keeps the crops, and the last variant is never removed',
		() =>
			Effect.gen(function* () {
				const { saved, layer } = yield* setup();
				const left = yield* Effect.gen(function* () {
					yield* savePanelImage(comic.id, panelId, both, []);
					const [before] = yield* Ref.get(saved);
					yield* removePanelVariant(comic.id, panelId, 'landscape');
					yield* removePanelVariant(comic.id, panelId, 'portrait');
					return { before, files: yield* files };
				}).pipe(Effect.provide(layer));
				const [after] = yield* Ref.get(saved);
				assert.isDefined(after?.panels[0]?.image?.portrait);
				assert.isUndefined(after?.panels[0]?.image?.landscape);
				assert.deepStrictEqual(cropsOf(after), cropsOf(left.before));
				assert.strictEqual(left.files.length, 5);
			}),
	);

	it.effect('a failed write keeps both the image and its files', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			yield* savePanelImage(comic.id, panelId, made, []).pipe(Effect.provide(layer));
			const [before] = yield* Ref.get(saved);
			const { layer: failing } = yield* setup({ failWrites: true, stored: before });
			const result = yield* Effect.gen(function* () {
				const outcome = yield* Effect.result(
					savePanelVariant(comic.id, panelId, 'landscape', landscape),
				);
				return { outcome, files: yield* files };
			}).pipe(Effect.provide(failing));
			assert.strictEqual(result.outcome._tag, 'Failure');
			// The failing library's store is new and empty: what the workflow stored went again.
			assert.strictEqual(result.files.length, 0);
		}),
	);
});

describe('a landscape whose portrait is redrawn (#883)', () => {
	const imageOf = (saved: Ref.Ref<ReadonlyArray<Comic>>) =>
		Effect.map(Ref.get(saved), ([after]) => after?.panels[0]?.image);

	it.effect(
		'REQ-883-1: a portrait drawn alone keeps the landscape, out of date, and a restore brings the pair back',
		() =>
			Effect.gen(function* () {
				const { saved, layer } = yield* setup();
				yield* Effect.gen(function* () {
					yield* savePanelImage(comic.id, panelId, made, []);
					yield* savePanelVariant(comic.id, panelId, 'landscape', landscape);
					const first = yield* imageOf(saved);
					// Drawn from its portrait, it matches it.
					assert.strictEqual(first?.landscapeOf, first?.portrait?.src);
					assert.isFalse(landscapeOutOfDate(first));

					yield* savePanelImage(comic.id, panelId, made, [], true);
					const redrawn = yield* imageOf(saved);
					assert.notStrictEqual(redrawn?.portrait?.src, first?.portrait?.src);
					assert.strictEqual(redrawn?.landscape?.src, first?.landscape?.src);
					assert.strictEqual(redrawn?.landscapeOf, first?.portrait?.src);
					assert.isTrue(landscapeOutOfDate(redrawn));
					// The landscape's file is one both the image and the step of undo point at.
					assert.isTrue((yield* files).includes(first?.landscape?.src ?? ''));

					yield* restorePreviousImage(comic.id, panelId);
					assert.deepStrictEqual(yield* imageOf(saved), first);

					// Redrawn twice, it still names the portrait it was drawn from.
					yield* savePanelImage(comic.id, panelId, made, [], true);
					yield* savePanelImage(comic.id, panelId, made, [], true);
					assert.strictEqual((yield* imageOf(saved))?.landscapeOf, first?.portrait?.src);
					assert.isTrue((yield* files).includes(first?.landscape?.src ?? ''));
				}).pipe(Effect.provide(layer));
			}),
	);

	it.effect('REQ-883-2: a landscape redrawn from the new portrait matches again', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			yield* Effect.gen(function* () {
				// Both made in one request: the landscape matched the portrait it came with.
				yield* savePanelImage(comic.id, panelId, both, []);
				assert.isFalse(landscapeOutOfDate(yield* imageOf(saved)));
				yield* savePanelImage(comic.id, panelId, made, [], true);
				const stale = yield* imageOf(saved);
				assert.isTrue(landscapeOutOfDate(stale));

				yield* savePanelVariant(comic.id, panelId, 'landscape', landscape);
				const matched = yield* imageOf(saved);
				assert.strictEqual(matched?.landscapeOf, matched?.portrait?.src);
				assert.strictEqual(matched?.portrait?.src, stale?.portrait?.src);
				assert.isFalse(landscapeOutOfDate(matched));
			}).pipe(Effect.provide(layer));
		}),
	);

	it.effect('a whole new image replaces the landscape too, and nothing is marked', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, both, []);
				yield* savePanelImage(comic.id, panelId, made, []);
				const image = yield* imageOf(saved);
				assert.isUndefined(image?.landscape);
				assert.isUndefined(image?.landscapeOf);
			}).pipe(Effect.provide(layer));
		}),
	);
});

describe("uploading the user's own picture as a panel's image (REQ-584)", () => {
	const upload = (picture?: { width: number; height: number }, options = {}) =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup({ ...options, ...(picture && { picture }) });
			const result = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, made, []);
				const variant = yield* Effect.result(
					uploadPanelImage(comic.id, panelId, new Blob([PICTURE])),
				);
				return { variant, left: yield* files };
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			return { ...result, panel: after?.panels[0], after };
		});

	it.effect('REQ-584-1: a taller picture is the portrait image, described by the scene', () =>
		Effect.gen(function* () {
			const { variant, panel } = yield* upload({ width: 300, height: 400 });
			assert.deepStrictEqual(variant, Result.succeed('portrait'));
			const portrait = panel?.image?.portrait;
			assert.deepStrictEqual([portrait?.width, portrait?.height], [300, 400]);
			assert.isUndefined(panel?.image?.landscape);
			assert.strictEqual(panel?.image?.alt, comic.panels[0]?.visualDescription);
		}),
	);

	it.effect('REQ-584-1: a square or wider picture is the landscape image', () =>
		Effect.gen(function* () {
			const { variant } = yield* upload({ width: 400, height: 400 });
			assert.deepStrictEqual(variant, Result.succeed('landscape'));
		}),
	);

	it.effect('REQ-584-6: a large picture is scaled down to the AI sizes', () =>
		Effect.gen(function* () {
			const { panel } = yield* upload({ width: 6000, height: 4000 });
			const { width, height } = panel?.image?.landscape ?? {};
			assert.deepStrictEqual([width, height], [1536, 1024]);
		}),
	);

	it.effect('REQ-584-4: keeps the replaced image to restore, and no crops come from it', () =>
		Effect.gen(function* () {
			const { panel } = yield* upload({ width: 300, height: 400 });
			assert.deepStrictEqual(panel?.imageCropIds, []);
			assert.strictEqual(panel?.previousImage?.image.alt, made.alt);
			assert.strictEqual(panel?.previousImage?.cropIds.length, 2);
		}),
	);

	it.effect('REQ-584-7: a file that is no picture stores nothing and changes nothing', () =>
		Effect.gen(function* () {
			const { variant, panel, left } = yield* upload(undefined);
			assert.isTrue(Result.isFailure(variant));
			assert.strictEqual(panel?.image?.alt, made.alt);
			assert.isUndefined(panel?.previousImage);
			assert.strictEqual(left.length, 5);
		}),
	);

	it.effect('REQ-025: deletes the stored picture when the write fails', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup({
				picture: { width: 300, height: 400 },
				failWrites: true,
			});
			const left = yield* Effect.gen(function* () {
				yield* Effect.flip(uploadPanelImage(comic.id, panelId, new Blob([PICTURE])));
				return yield* files;
			}).pipe(Effect.provide(layer));
			assert.deepStrictEqual(left, []);
			assert.isUndefined((yield* Ref.get(saved))[0]?.panels[0]?.image);
		}),
	);
});

describe("removing and restoring a panel's image", () => {
	it.effect('REQ-048, REQ-049: restores the last image and its crops, one step back', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const { second, left, again } = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* savePanelImage(comic.id, panelId, both, []);
				const [second] = yield* Ref.get(saved);
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* restorePreviousImage(comic.id, panelId);
				const left = yield* files;
				const again = yield* Effect.flip(restorePreviousImage(comic.id, panelId));
				return { second, left, again };
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			const [panel, earlier] = [after?.panels[0], second?.panels[0]];
			assert.deepStrictEqual(panel?.image, earlier?.image);
			assert.deepStrictEqual(panel?.imageCropIds, earlier?.imageCropIds);
			assert.deepStrictEqual(cropsOf(after), earlier?.imageCropIds);
			assert.isUndefined(panel?.previousImage);
			// Two variants and two crops of each character: the other two images' files are gone.
			assert.strictEqual(left.length, 6);
			assert.strictEqual(again._tag, 'NoPreviousImageError');
		}),
	);

	it.effect('REQ-017: removes the image, the one kept to restore, and all their files', () =>
		Effect.gen(function* () {
			const { saved, layer } = yield* setup();
			const left = yield* Effect.gen(function* () {
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* savePanelImage(comic.id, panelId, made, []);
				yield* removePanelImageFiles(comic.id, panelId);
				return yield* files;
			}).pipe(Effect.provide(layer));
			const [after] = yield* Ref.get(saved);
			// The panel is as it was before it had an image.
			assert.deepStrictEqual(after?.panels[0], comic.panels[0]);
			assert.deepStrictEqual(cropsOf(after), []);
			assert.deepStrictEqual(left, []);
		}),
	);
});
