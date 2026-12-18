// Images live in the origin private file system (OPFS) exactly as v1 wrote them: one
// file per image at the root, named `<uuid>.webp`, and the comic refers to it by that
// name. v2 never copies or renames a file (docs/v2/ux-proposal.md, "Saved comics from
// v1"). A name that starts with `/` is a file bundled with the app, such as v1's example
// images; it is not in the store and is never deleted.
import { Context, Effect, Layer, Ref, Schema } from 'effect';
import { Ids } from '../ids';

export class AssetNotFoundError extends Schema.TaggedError<AssetNotFoundError>()(
	'AssetNotFoundError',
	{ assetId: Schema.String },
) {}

/** OPFS refused a read, write, delete or listing. */
export class AssetStorageError extends Schema.TaggedError<AssetStorageError>()(
	'AssetStorageError',
	{ operation: Schema.Literals(['read', 'write', 'remove', 'list']) },
) {}

const isBundled = (assetId: string) => assetId.startsWith('/');

export class AssetStore extends Context.Service<
	AssetStore,
	{
		/** Stores the image and returns the name the comic refers to it by. */
		readonly put: (blob: Blob) => Effect.Effect<string, AssetStorageError>;
		readonly read: (assetId: string) => Effect.Effect<Blob, AssetNotFoundError | AssetStorageError>;
		/** Deletes a stored image; one already gone, or a bundled one, is left alone. */
		readonly remove: (assetId: string) => Effect.Effect<void, AssetStorageError>;
		/** The names of every stored image. */
		readonly list: Effect.Effect<ReadonlyArray<string>, AssetStorageError>;
	}
>()('tusch/client/AssetStore') {
	/** The browser's OPFS. */
	static readonly layer = Layer.effect(
		AssetStore,
		Effect.gen(function* () {
			const ids = yield* Ids;
			return makeOpfsStore(() => navigator.storage.getDirectory(), ids);
		}),
	);

	/** A store in memory, for tests. */
	static readonly layerMemory = Layer.effect(
		AssetStore,
		Effect.gen(function* () {
			const ids = yield* Ids;
			const files = yield* Ref.make(new Map<string, Blob>());
			return AssetStore.of({
				put: (blob) =>
					Effect.gen(function* () {
						const name = `${yield* ids.next}.webp`;
						yield* Ref.update(files, (all) => new Map(all).set(name, blob));
						return name;
					}),
				read: (assetId) =>
					Effect.flatMap(Ref.get(files), (all) => {
						const blob = all.get(assetId);
						return blob ? Effect.succeed(blob) : Effect.fail(new AssetNotFoundError({ assetId }));
					}),
				remove: (assetId) =>
					Ref.update(files, (all) => {
						const next = new Map(all);
						next.delete(assetId);
						return next;
					}),
				list: Effect.map(Ref.get(files), (all) => [...all.keys()]),
			});
		}),
	);
}

const isNotFound = (error: unknown) =>
	error instanceof DOMException && error.name === 'NotFoundError';

/** The store over an OPFS directory; `root` is the origin's root, as v1 used it. */
export function makeOpfsStore(
	root: () => Promise<FileSystemDirectoryHandle>,
	ids: Ids['Service'],
): AssetStore['Service'] {
	const directory = (operation: AssetStorageError['operation']) =>
		Effect.tryPromise({ try: root, catch: () => new AssetStorageError({ operation }) });

	const remove = (assetId: string) =>
		isBundled(assetId)
			? Effect.void
			: Effect.flatMap(directory('remove'), (dir) =>
					Effect.tryPromise({
						try: () =>
							dir.removeEntry(assetId).catch((error: unknown) => {
								if (!isNotFound(error)) {
									throw error;
								}
							}),
						catch: () => new AssetStorageError({ operation: 'remove' }),
					}),
				);

	return AssetStore.of({
		put: (blob) =>
			Effect.gen(function* () {
				const name = `${yield* ids.next}.webp`;
				const dir = yield* directory('write');
				yield* Effect.tryPromise({
					try: async () => {
						const handle = await dir.getFileHandle(name, { create: true });
						const writable = await handle.createWritable();
						await writable.write(blob);
						await writable.close();
					},
					catch: () => new AssetStorageError({ operation: 'write' }),
				}).pipe(
					// A failed write may leave an empty entry, and the caller never learns its name.
					Effect.tapError(() => Effect.ignore(remove(name))),
				);
				return name;
			}),
		read: (assetId) =>
			isBundled(assetId)
				? Effect.fail(new AssetNotFoundError({ assetId }))
				: Effect.flatMap(directory('read'), (dir) =>
						Effect.tryPromise({
							try: async () => (await dir.getFileHandle(assetId)).getFile(),
							catch: (error) =>
								isNotFound(error)
									? new AssetNotFoundError({ assetId })
									: new AssetStorageError({ operation: 'read' }),
						}),
					),
		remove,
		list: Effect.flatMap(directory('list'), (dir) =>
			Effect.tryPromise({
				try: async () => {
					const names: string[] = [];
					for await (const name of dir.keys()) {
						names.push(name);
					}
					return names;
				},
				catch: () => new AssetStorageError({ operation: 'list' }),
			}),
		),
	});
}
