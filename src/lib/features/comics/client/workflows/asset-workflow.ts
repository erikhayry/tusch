import { Effect, Exit, Ref } from 'effect';
import { AssetStore, type AssetStorageError } from '#lib/client/assets/asset-store.ts';
import type { Comic, ResponsivePanelImage } from '#lib/types/comic.ts';
import { ComicRepository } from '../comic-repository';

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
const assetIdsOf = (comics: ReadonlyArray<Comic>): Set<string> =>
	new Set(comics.flatMap(assetIdsIn));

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
