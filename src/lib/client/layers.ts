import { Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { KeyValueStore } from 'effect/persistence';
import { AssetStore } from './assets/asset-store';
import { ImageCrop } from './crop';
import { Ids } from './ids';
import { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { ComicPersistence } from '#lib/features/comics/client/comic-persistence.ts';

/**
 * The comics and their image files, which the root holds for the whole app
 * (docs/rules/architecture.md, "Routes"). Ids is shared too: the image workflows name crops.
 */
export const ComicsLive = Layer.mergeAll(
	ComicRepository.layer.pipe(Layer.provide(ComicPersistence.layer)),
	AssetStore.layer,
	ImageCrop.layer,
).pipe(Layer.provideMerge(Ids.layer));

/** The browser's storage and HTTP client: the platform Layers the entry module provides. */
export const BrowserLive = Layer.mergeAll(
	KeyValueStore.layerStorage(() => localStorage),
	FetchHttpClient.layer,
);
