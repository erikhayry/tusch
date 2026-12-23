// How much of this browser's storage the comics and saved styles take (#1031), for Settings.
import { Context, Effect, Layer, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Query } from 'effect/ui';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { SAVED_STYLES_STORAGE_KEY } from '../contracts/saved-style';
import { COMICS_KEY } from './comic-persistence';
import { ComicRepository } from './comic-repository';
import { readSavedStyles } from './saved-style-store';

/** The storage couldn't be read, so there is no total. */
export class StorageUseError extends Schema.TaggedError<StorageUseError>()('StorageUseError', {}) {}

export const StorageUseSchema = Schema.Struct({
	/** What Tusch keeps: every comic, its images and the saved styles, in bytes. */
	used: Schema.Number,
	/** What the browser lets this site keep, in bytes; null when it doesn't say. */
	allowed: Schema.NullOr(Schema.Number),
});
export type StorageUse = typeof StorageUseSchema.Type;

/** What the browser lets this site keep. Its own total also counts the installed app's files. */
export class StorageAllowance extends Context.Service<
	StorageAllowance,
	{ readonly bytes: Effect.Effect<number | null> }
>()('tusch/comics/StorageAllowance') {
	static readonly layer = Layer.succeed(StorageAllowance, {
		bytes: Effect.tryPromise(() => navigator.storage.estimate()).pipe(
			Effect.map(({ quota }) => quota ?? null),
			Effect.orElseSucceed(() => null),
		),
	});
}

export class GetStorageUse extends Query.Service<GetStorageUse>()('tusch/comics/GetStorageUse', {
	success: StorageUseSchema,
	error: StorageUseError,
	// Added up each time Settings opens: drawing, importing and deleting all change it.
	staleTime: 0,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			const allowance = yield* StorageAllowance;
			const repository = yield* ComicRepository;
			const store = yield* KeyValueStore.KeyValueStore;
			// A list the user emptied still has its brackets, which are nothing of theirs.
			const listSize = <E>(list: Effect.Effect<ReadonlyArray<unknown>, E>, key: string) =>
				Effect.gen(function* () {
					return (yield* list).length === 0 ? 0 : new Blob([(yield* store.get(key)) ?? '']).size;
				});
			const styles = Effect.provideService(readSavedStyles, KeyValueStore.KeyValueStore, store);
			return () =>
				Effect.gen(function* () {
					const sizes = yield* Effect.all(
						[
							assets.size,
							listSize(repository.all, COMICS_KEY),
							listSize(styles, SAVED_STYLES_STORAGE_KEY),
						],
						{ concurrency: 'unbounded' },
					);
					return {
						used: sizes.reduce((sum, size) => sum + size, 0),
						allowed: yield* allowance.bytes,
					};
				}).pipe(Effect.mapError(() => new StorageUseError()));
		}),
	).pipe(Layer.provide(StorageAllowance.layer));
}
