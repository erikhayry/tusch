import { Effect, Exit, Ref } from 'effect';
import { AssetStore, type AssetStorageError } from '#lib/client/assets/asset-store.ts';
import type { Comic, ResponsivePanelImage } from '#lib/types/comic.ts';
import { ComicRepository } from '../comic-repository';

/** Every image file the comics refer to. */
function assetIdsOf(comics: ReadonlyArray<Comic>): Set<string> {
	const ids = new Set<string>();
	const addImage = (image: ResponsivePanelImage | undefined) => {
		for (const variant of [image?.portrait, image?.landscape]) {
			if (variant) {
				ids.add(variant.src);
			}
		}
	};
	for (const comic of comics) {
		addImage(comic.cover);
		addImage(comic.previousCover);
		for (const panel of comic.panels) {
			addImage(panel.image);
			addImage(panel.previousImage?.image);
		}
		for (const character of comic.characters) {
			for (const image of character.images) {
				// `previous` is the one undo step of a crop fix; its files go with the image.
				for (const crops of [image, image.previous]) {
					if (crops) {
						ids.add(crops.head.src);
						ids.add(crops.full.src);
					}
				}
			}
		}
	}
	return ids;
}

/** Stores an image for the workflow and returns its name, to put in the comic. */
export type Stage = (blob: Blob) => Effect.Effect<string, AssetStorageError>;

/**
 * Runs a workflow that stores images, then runs one domain command (REQ-025). If the
 * workflow fails or is interrupted, the files it staged are deleted. If it succeeds,
 * files that no comic refers to any more are deleted: the ones the command replaced,
 * and any staged file it didn't use. A file that can't be deleted is logged; the
 * workflow's own result stands.
 */
export const runAssetWorkflow = <A, E, R>(body: (stage: Stage) => Effect.Effect<A, E, R>) =>
	Effect.gen(function* () {
		const assets = yield* AssetStore;
		const repository = yield* ComicRepository;
		const before = yield* repository.all;
		const staged = yield* Ref.make<ReadonlyArray<string>>([]);

		// Uninterruptible, so a file that was written always has its name recorded.
		const stage: Stage = (blob) =>
			Effect.uninterruptible(
				Effect.tap(assets.put(blob), (name) => Ref.update(staged, (names) => [...names, name])),
			);

		const removeAll = (names: Iterable<string>) =>
			Effect.forEach(
				names,
				(name) =>
					assets
						.remove(name)
						.pipe(
							Effect.catchTag('AssetStorageError', () =>
								Effect.logWarning(`Could not delete the image file ${name}`),
							),
						),
				{ concurrency: 'unbounded', discard: true },
			);

		const cleanUp = Effect.gen(function* () {
			const referenced = assetIdsOf(yield* repository.all);
			const candidates = new Set([...assetIdsOf(before), ...(yield* Ref.get(staged))]);
			yield* removeAll([...candidates].filter((name) => !referenced.has(name)));
		}).pipe(
			Effect.catchTag('ComicStorageError', () =>
				Effect.logWarning('Could not read the comics to clean up image files'),
			),
		);

		return yield* body(stage).pipe(
			Effect.onExit((exit) =>
				Exit.isSuccess(exit) ? cleanUp : Effect.flatMap(Ref.get(staged), removeAll),
			),
		);
	});
