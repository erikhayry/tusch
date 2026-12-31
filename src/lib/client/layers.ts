import { Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { KeyValueStore } from 'effect/persistence';
import { AssetStore } from './assets/asset-store';
import { ImageCrop } from './crop';
import { Ids } from './ids';
import { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicPersistence } from '#lib/features/comics/client/comic-persistence.ts';
import { sweepUnusedPictures } from '#lib/features/comics/client/unused-pictures.ts';

/**
 * Starts the sweep for unused pictures (#1100) once, when the app opens; nothing waits for it.
 * It has its own store, since the sweep needs no comic loaded.
 */
const UnusedPicturesLive = Layer.effectDiscard(Effect.forkScoped(sweepUnusedPictures)).pipe(
	Layer.provide(AssetStore.layer.pipe(Layer.provide(Ids.layer))),
);

/**
 * The comics and their image files, which the root holds for the whole app
 * (docs/rules/architecture.md, "Routes"). Ids is shared too: the image workflows name crops.
 */
export const ComicsLive = Layer.mergeAll(
	ComicRepository.layer.pipe(Layer.provide(ComicPersistence.layer)),
	AssetStore.layer,
	ImageCrop.layer,
	UnusedPicturesLive,
).pipe(Layer.provideMerge(Ids.layer));

/** The browser's storage and HTTP client: the platform Layers the entry module provides. */
export const BrowserLive = Layer.mergeAll(
	KeyValueStore.layerStorage(() => localStorage),
	FetchHttpClient.layer,
);
