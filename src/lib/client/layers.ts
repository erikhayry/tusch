import { Layer } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { ComicRepository } from '#lib/features/comics/client/comic-commands.ts';
import { ComicPersistence } from '#lib/features/comics/client/comic-persistence.ts';

/** The comics, which the root holds for the whole app (docs/rules/architecture.md, "Routes"). */
export const ComicsLive = ComicRepository.layer.pipe(Layer.provide(ComicPersistence.layer));

/** The browser's storage: the platform Layer the entry module provides. */
export const BrowserLive = KeyValueStore.layerStorage(() => localStorage);
