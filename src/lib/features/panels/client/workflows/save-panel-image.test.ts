import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref, Result } from 'effect';
import { removePanelImageFiles, restorePreviousImage, savePanelImage } from './save-panel-image';
import { uploadPanelImage } from './upload-panel-image';
import { PICTURE, both, comic, cropsOf, files, hero, made, panelId, setup } from './image-library';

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
