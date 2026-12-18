import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { makeOpfsStore } from './asset-store';

/** v1 named each image `<uuid>.webp` and kept it at the OPFS root. */
const V1_FILE = '3f2b8c1e-9a4d-4e6f-8b1a-2c3d4e5f6a7b.webp';

const notFound = () => new DOMException('missing', 'NotFoundError');

/** An OPFS root directory in memory, with the calls the store makes. */
function fakeRoot(initial: Record<string, string> = {}, options: { failWrites?: boolean } = {}) {
	const files = new Map(Object.entries(initial).map(([name, text]) => [name, new Blob([text])]));
	const root = {
		getFileHandle: async (name: string, opts?: { create?: boolean }) => {
			if (!files.has(name) && !opts?.create) {
				throw notFound();
			}
			if (!files.has(name)) {
				files.set(name, new Blob([]));
			}
			return {
				getFile: async () => files.get(name) ?? new Blob([]),
				createWritable: async () => {
					if (options.failWrites) {
						throw new DOMException('full', 'QuotaExceededError');
					}
					return {
						write: async (blob: Blob) => {
							files.set(name, blob);
						},
						close: async () => undefined,
					};
				},
			};
		},
		removeEntry: async (name: string) => {
			if (!files.delete(name)) {
				throw notFound();
			}
		},
		keys: async function* () {
			yield* files.keys();
		},
	} as unknown as FileSystemDirectoryHandle;
	return { files, root: async () => root };
}

const ids = { next: Effect.succeed('aaaaaaaa-1111-4111-8111-000000000001') };

describe('the OPFS asset store', () => {
	it.effect('reads an image v1 wrote, by the name the comic stores', () =>
		Effect.gen(function* () {
			const { root } = fakeRoot({ [V1_FILE]: 'v1 image' });
			const blob = yield* makeOpfsStore(root, ids).read(V1_FILE);
			assert.strictEqual(yield* Effect.promise(() => blob.text()), 'v1 image');
		}),
	);

	it.effect('writes new images the way v1 did: `<id>.webp` at the root', () =>
		Effect.gen(function* () {
			const { files, root } = fakeRoot();
			const name = yield* makeOpfsStore(root, ids).put(new Blob(['new']));
			assert.strictEqual(name, 'aaaaaaaa-1111-4111-8111-000000000001.webp');
			assert.deepStrictEqual([...files.keys()], [name]);
		}),
	);

	it.effect('a failed write leaves no empty file', () =>
		Effect.gen(function* () {
			const { files, root } = fakeRoot({}, { failWrites: true });
			const error = yield* Effect.flip(makeOpfsStore(root, ids).put(new Blob(['new'])));
			assert.strictEqual(error._tag, 'AssetStorageError');
			assert.strictEqual(files.size, 0);
		}),
	);

	it.effect('a missing image is a typed error', () =>
		Effect.gen(function* () {
			const { root } = fakeRoot();
			const error = yield* Effect.flip(makeOpfsStore(root, ids).read(V1_FILE));
			assert.strictEqual(error._tag, 'AssetNotFoundError');
		}),
	);

	it.effect('deleting leaves bundled images alone and accepts one already gone', () =>
		Effect.gen(function* () {
			const { files, root } = fakeRoot({ [V1_FILE]: 'x' });
			const store = makeOpfsStore(root, ids);
			yield* store.remove('/examples/simple/a1-portrait.png');
			yield* store.remove('gone.webp');
			assert.deepStrictEqual(yield* store.list, [V1_FILE]);
			yield* store.remove(V1_FILE);
			assert.strictEqual(files.size, 0);
		}),
	);
});
