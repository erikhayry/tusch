// Images live in the origin private file system (OPFS) exactly as v1 wrote them: one
// file per image at the root, named `<uuid>.webp`, and the comic refers to it by that
// name. v2 never copies or renames a file (docs/v2/ux-proposal.md, "Saved comics from
// v1"). A name that starts with `/` is a file bundled with the app, such as v1's example
// images; it is not in the store and is never deleted.
import { Context, Effect, Layer, Option, Ref, Schema, Semaphore } from 'effect';
import { Ids } from '../ids';
import { makeSmallCopy, smallCopyOf } from './small-copy';

/** The Web Lock every tab of the origin takes to save a picture (`AssetStore.exclusive`). */
const PICTURES_LOCK = 'tusch-pictures';

/**
 * Holds the origin's picture lock while `effect` runs. A tab that waits can give its request up
 * when interrupted. A tab that holds it lets go when it closes or reloads, so a save cut short
 * by a reload never keeps the other tabs out.
 */
const withPicturesLock = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
	Effect.acquireUseRelease(
		Effect.callback<() => void>((resume) => {
			const controller = new AbortController();
			navigator.locks
				.request(
					PICTURES_LOCK,
					{ signal: controller.signal },
					() => new Promise<void>((held) => resume(Effect.succeed(() => held()))),
				)
				.catch((error: unknown) => {
					// Only an interrupted wait is expected; any other failure is a defect, not a hang.
					if (!controller.signal.aborted) {
						resume(Effect.die(error));
					}
				});
			return Effect.sync(() => controller.abort());
		}),
		() => effect,
		(release) => Effect.sync(release),
	);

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
		/**
		 * Deletes a stored image and its small copy; one already gone, or a bundled one, is left
		 * alone.
		 */
		readonly remove: (assetId: string) => Effect.Effect<void, AssetStorageError>;
		/**
		 * Makes the small copy of a stored image if it has none, as images stored before copies
		 * existed don't. A copy that can't be made is logged, and the image still shows in full.
		 */
		readonly ensureSmallCopy: (assetId: string) => Effect.Effect<void, AssetStorageError>;
		/** The names of every stored image. */
		readonly list: Effect.Effect<ReadonlyArray<string>, AssetStorageError>;
		/** How many bytes the stored images and their small copies take (#1031). */
		readonly size: Effect.Effect<number, AssetStorageError>;
		/**
		 * Runs `effect` while no other tab saves a picture: a workflow holds it from its first
		 * staged file until its comic names the file, so the sweep for unused pictures (#1100)
		 * never takes one being saved.
		 */
		readonly exclusive: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
	}
>()('tusch/client/AssetStore') {
	/** The browser's OPFS. */
	static readonly layer = Layer.effect(
		AssetStore,
		Effect.gen(function* () {
			const ids = yield* Ids;
			return AssetStore.of({
				...makeOpfsStore(() => navigator.storage.getDirectory(), ids),
				exclusive: withPicturesLock,
			});
		}),
	);

	/** A store in memory, for tests. */
	static readonly layerMemory = Layer.effect(
		AssetStore,
		Effect.gen(function* () {
			const ids = yield* Ids;
			const files = yield* Ref.make(new Map<string, Blob>());
			const lock = yield* Semaphore.make(1);
			return AssetStore.of({
				exclusive: (effect) => lock.withPermit(effect),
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
						next.delete(smallCopyOf(assetId));
						return next;
					}),
				// Small copies need the browser's image decoder, so the memory store keeps none.
				ensureSmallCopy: () => Effect.void,
				list: Effect.map(Ref.get(files), (all) => [...all.keys()]),
				size: Effect.map(Ref.get(files), (all) =>
					[...all.values()].reduce((sum, { size }) => sum + size, 0),
				),
			});
		}),
	);
}

const isNotFound = (error: unknown) =>
	error instanceof DOMException && error.name === 'NotFoundError';

const sizeOf = (handle: FileSystemFileHandle) =>
	handle.getFile().then(
		({ size }) => size,
		(error: unknown) => {
			if (isNotFound(error)) {
				return 0;
			}
			throw error;
		},
	);

/**
 * The store over an OPFS directory; `root` is the origin's root, as v1 used it. The lock is
 * added by the layer, so the store itself is the same for every caller.
 */
export function makeOpfsStore(
	root: () => Promise<FileSystemDirectoryHandle>,
	ids: Ids['Service'],
): Omit<AssetStore['Service'], 'exclusive'> {
	const directory = (operation: AssetStorageError['operation']) =>
		Effect.tryPromise({ try: root, catch: () => new AssetStorageError({ operation }) });

	/** Deletes one file; one already gone is left alone. */
	const removeFile = (dir: FileSystemDirectoryHandle, name: string) =>
		Effect.tryPromise({
			try: () =>
				dir.removeEntry(name).catch((error: unknown) => {
					if (!isNotFound(error)) {
						throw error;
					}
				}),
			catch: () => new AssetStorageError({ operation: 'remove' }),
		});

	/** Writes a file, replacing any with the name. A failed write leaves no entry behind. */
	const writeFile = (name: string, blob: Blob) =>
		Effect.gen(function* () {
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
				// The caller never learns the name, so nothing else would delete the empty entry.
				Effect.tapError(() => Effect.ignore(removeFile(dir, name))),
			);
		});

	/** Whether a file with the name is in the directory. */
	const exists = (name: string) =>
		Effect.flatMap(directory('read'), (dir) =>
			Effect.tryPromise({
				try: () =>
					dir.getFileHandle(name).then(
						() => true,
						(error: unknown) => {
							if (isNotFound(error)) {
								return false;
							}
							throw error;
						},
					),
				catch: () => new AssetStorageError({ operation: 'read' }),
			}),
		);

	const readFile = (name: string) =>
		Effect.flatMap(directory('read'), (dir) =>
			Effect.tryPromise({
				try: async () => (await dir.getFileHandle(name)).getFile(),
				catch: (error) =>
					isNotFound(error)
						? new AssetNotFoundError({ assetId: name })
						: new AssetStorageError({ operation: 'read' }),
			}),
		);

	/** Makes the small copy of a stored image, from its full file, if the copy is missing. */
	const ensureSmallCopy = (assetId: string) =>
		isBundled(assetId)
			? Effect.void
			: Effect.gen(function* () {
					const copy = smallCopyOf(assetId);
					if (yield* exists(copy)) {
						return;
					}
					const full = yield* readFile(assetId).pipe(Effect.option);
					if (Option.isNone(full)) {
						return;
					}
					const small = yield* makeSmallCopy(full.value).pipe(
						Effect.catchTag('SmallCopyError', () =>
							Effect.logWarning(`Could not make a small copy of ${assetId}`).pipe(Effect.as(null)),
						),
					);
					if (small !== null) {
						yield* writeFile(copy, small);
					}
				});

	const remove = (assetId: string) =>
		isBundled(assetId)
			? Effect.void
			: Effect.flatMap(directory('remove'), (dir) =>
					Effect.all([removeFile(dir, assetId), removeFile(dir, smallCopyOf(assetId))], {
						discard: true,
					}),
				);

	return {
		put: (blob) =>
			Effect.gen(function* () {
				const name = `${yield* ids.next}.webp`;
				// The copy is made from the blob in hand while the full file is written: a drawing
				// stores up to seven images, and reading each back to copy it made the drawing
				// slower to end (#902). Best effort: an image without its copy gets one when shown.
				const [, small] = yield* Effect.all(
					[writeFile(name, blob), makeSmallCopy(blob).pipe(Effect.option)],
					{ concurrency: 2 },
				);
				if (Option.isSome(small)) {
					yield* writeFile(smallCopyOf(name), small.value).pipe(Effect.ignore);
				}
				return name;
			}),
		read: (assetId) =>
			isBundled(assetId) ? Effect.fail(new AssetNotFoundError({ assetId })) : readFile(assetId),
		remove,
		ensureSmallCopy,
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
		size: Effect.flatMap(directory('list'), (dir) =>
			Effect.tryPromise({
				try: async () => {
					let sum = 0;
					for await (const handle of dir.values()) {
						// One deleted since it was listed takes no room.
						sum += handle.kind === 'file' ? await sizeOf(handle) : 0;
					}
					return sum;
				},
				catch: () => new AssetStorageError({ operation: 'list' }),
			}),
		),
	};
}
