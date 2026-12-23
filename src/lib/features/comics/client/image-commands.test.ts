import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref, Struct } from 'effect';
import { type Comic, type ResponsivePanelImage } from '#lib/types/comic.ts';
import { ComicRepository } from './comic-repository';
import { keepCover, removeCover, restoreCover, setCover, setCoverVariants } from './cover-commands';
import { approvePanelImages, keepPanelImage } from './panel-image-commands';
import { allComics, first, firstId, firstPanelId, storage } from './stored-library.fixture';

describe('the cover (REQ-413)', () => {
	const cover = (src: string) => ({ alt: 'Cover', portrait: { src, width: 2, height: 3 } });
	const run = <A, E>(effect: Effect.Effect<A, E, ComicRepository>) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const result = yield* Effect.result(
				Effect.gen(function* () {
					yield* effect;
					return (yield* allComics).find(({ id }) => id === firstId);
				}).pipe(Effect.provide(layer)),
			);
			return { result, writes: (yield* Ref.get(writes)).length };
		});

	it.effect('REQ-413-5: a new cover keeps only the one it replaced to restore, in one write', () =>
		Effect.gen(function* () {
			const { result, writes } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
				}),
			);
			assert.strictEqual(writes, 2);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.deepStrictEqual(result.success?.cover, cover('b.webp'));
				assert.deepStrictEqual(result.success?.previousCover, cover('a.webp'));
			}
		}),
	);

	it.effect('REQ-413-3: restore brings the previous cover back and keeps nothing to restore', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
					yield* restoreCover(firstId);
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.deepStrictEqual(result.success?.cover, cover('a.webp'));
				assert.isUndefined(result.success?.previousCover);
			}
		}),
	);

	it.effect('REQ-413-6: a cover never replaced has nothing to restore', () =>
		Effect.gen(function* () {
			const { result, writes } = yield* run(
				Effect.gen(function* () {
					yield* removeCover(firstId);
					yield* restoreCover(firstId);
				}),
			);
			assert.strictEqual(writes, 1);
			assert.isTrue(result._tag === 'Failure' && result.failure._tag === 'NoPreviousCoverError');
		}),
	);

	it.effect('REQ-413-7: deleting the cover drops the previous one too', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('b.webp'));
					yield* removeCover(firstId);
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.isUndefined(result.success?.cover);
				assert.isUndefined(result.success?.previousCover);
			}
		}),
	);

	it.effect('REQ-280-1: a variant change keeps the step of undo as it was', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
					yield* setCoverVariants(firstId, {
						...cover('b.webp'),
						landscape: { src: 'c.webp', width: 3, height: 2 },
					});
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.strictEqual(result.success?.cover?.landscape?.src, 'c.webp');
				assert.deepStrictEqual(result.success?.previousCover, cover('a.webp'));
			}
		}),
	);
});

describe('keepPanelImage (#757)', () => {
	const frame = (src: string) => ({ src, width: 2, height: 3 });
	const image = { alt: 'new', portrait: frame('new.webp') };
	const old = { alt: 'old', portrait: frame('old.webp') };
	const redrawn = (comic: Comic | undefined): Comic =>
		({
			...comic,
			panels: comic?.panels.map((panel, index) =>
				index === 0 ? { ...panel, image, previousImage: { image: old, cropIds: [] } } : panel,
			),
		}) as Comic;

	it.effect('keeps the new picture and lets the last one go, in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [redrawn(first)] });
			const panel = yield* Effect.gen(function* () {
				yield* keepPanelImage(firstId, firstPanelId);
				return (yield* allComics)[0]?.panels[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(panel?.image, image);
			assert.isUndefined(panel?.previousImage);
		}),
	);

	it.effect('a panel with no last picture is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const error = yield* keepPanelImage(firstId, firstPanelId).pipe(
				Effect.flip,
				Effect.provide(layer),
			);
			assert.strictEqual(error._tag, 'NoPreviousImageError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});

describe('approvePanelImages (#881)', () => {
	const frame = (src: string) => ({ src, width: 2, height: 3 });
	const withImage = (comic: Comic | undefined, image: ResponsivePanelImage): Comic =>
		({
			...comic,
			panels: comic?.panels.map((panel, index) => (index === 0 ? { ...panel, image } : panel)),
		}) as Comic;

	const approves = (image: ResponsivePanelImage, file: string) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [withImage(first, image)] });
			const panel = yield* Effect.gen(function* () {
				yield* approvePanelImages(firstId, [firstPanelId]);
				return (yield* allComics)[0]?.panels[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(panel?.image, { ...image, approved: file });
		});

	it.effect('names the portrait as the approved picture, in one write', () =>
		approves({ alt: 'a', portrait: frame('p.webp'), landscape: frame('l.webp') }, 'p.webp'),
	);

	it.effect('names the landscape when the image has no portrait', () =>
		approves({ alt: 'a', landscape: frame('l.webp') }, 'l.webp'),
	);

	it.effect('REQ-882-8: approves several panels in one write', () =>
		Effect.gen(function* () {
			const image = { alt: 'a', portrait: frame('p.webp') };
			const comic = {
				...first,
				panels: first?.panels.map((panel) => ({ ...panel, image })),
			} as Comic;
			const ids = comic.panels.slice(0, 2).map(({ id }) => id);
			const { writes, layer } = yield* storage({ comics: [comic] });
			const panels = yield* Effect.gen(function* () {
				yield* approvePanelImages(firstId, ids);
				return (yield* allComics)[0]?.panels ?? [];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(
				panels.map((panel) => panel.image?.approved),
				panels.map((_, index) => (index < 2 ? 'p.webp' : undefined)),
			);
		}),
	);

	it.effect('a panel with no image is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({
				comics: [
					{
						...first,
						panels: first?.panels.map((panel) => Struct.omit(panel, ['image'])),
					} as Comic,
				],
			});
			const error = yield* approvePanelImages(firstId, [firstPanelId]).pipe(
				Effect.flip,
				Effect.provide(layer),
			);
			assert.strictEqual(error._tag, 'NoPanelImageError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});

describe('keepCover (#758)', () => {
	const cover = (src: string) => ({ alt: src, portrait: { src, width: 2, height: 3 } });

	it.effect('keeps the new cover and lets the last one go, in one write', () =>
		Effect.gen(function* () {
			const redrawn = {
				...first,
				cover: cover('new.webp'),
				previousCover: cover('old.webp'),
			} as Comic;
			const { writes, layer } = yield* storage({ comics: [redrawn] });
			const comic = yield* Effect.gen(function* () {
				yield* keepCover(firstId);
				return (yield* allComics)[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comic?.cover, cover('new.webp'));
			assert.isUndefined(comic?.previousCover);
		}),
	);

	it.effect('a cover never redrawn is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const plain = Struct.omit(first as Comic, ['previousCover']);
			const { writes, layer } = yield* storage({ comics: [plain] });
			const error = yield* keepCover(firstId).pipe(Effect.flip, Effect.provide(layer));
			assert.strictEqual(error._tag, 'NoPreviousCoverError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});
