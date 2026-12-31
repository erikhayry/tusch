// The saved styles: read from v1's key, saved with their picture in OPFS, and deleted with it
// A comic made in a saved style keeps its own copy of the description (REQ-604-4).
import { Effect, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command, Query } from 'effect/ui';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import {
	SAVED_STYLES_STORAGE_KEY,
	type SavedStyle,
	SavedStyleSchema,
	SaveStyleInputSchema,
} from '../contracts/saved-style.ts';

export class SavedStyleStorageError extends Schema.TaggedError<SavedStyleStorageError>()(
	'SavedStyleStorageError',
	{},
) {}

const StylesTag = Query.Tag('savedStyles');

const decodeList = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Array(Schema.Unknown)));
const decodeStyle = Schema.decodeUnknownOption(SavedStyleSchema);
const decodeAllStyles = Schema.decodeUnknownEffect(
	Schema.fromJsonString(Schema.Array(SavedStyleSchema)),
);

/**
 * The saved styles in the order they were saved. A missing or unreadable list reads as none, and
 * a style that doesn't decode is left out, so one bad entry never hides the others.
 */
export const readSavedStyles = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	const stored = yield* store.get(SAVED_STYLES_STORAGE_KEY);
	return Option.match(decodeList(stored), {
		onNone: (): ReadonlyArray<SavedStyle> => [],
		onSome: (entries) => entries.flatMap((entry) => Option.toArray(decodeStyle(entry))),
	});
}).pipe(Effect.orElseSucceed((): ReadonlyArray<SavedStyle> => []));

/**
 * Every saved style, or a failure when the list or any one of its entries can't be read. The
 * sweep for unused pictures (#1100) needs all of them: an entry it can't read may name a picture.
 */
export const readWholeSavedStyles = Effect.gen(function* () {
	const store = yield* KeyValueStore.KeyValueStore;
	const stored = yield* store.get(SAVED_STYLES_STORAGE_KEY);
	return stored === undefined ? [] : yield* decodeAllStyles(stored);
});

const writeSavedStyles = Effect.fn('writeSavedStyles')(function* (
	styles: ReadonlyArray<SavedStyle>,
) {
	const store = yield* KeyValueStore.KeyValueStore;
	yield* store
		.set(SAVED_STYLES_STORAGE_KEY, JSON.stringify(styles))
		.pipe(Effect.mapError(() => new SavedStyleStorageError()));
});

/** The server's base64 WebP as a file to keep. */
const pictureBlob = (base64: string) =>
	new Blob([Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0)], {
		type: 'image/webp',
	});

export class ListSavedStyles extends Query.Service<ListSavedStyles>()(
	'tusch/comics/ListSavedStyles',
	{ success: Schema.Array(SavedStyleSchema), staleTime: 'Infinity', tags: [StylesTag] },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			const read = Effect.provideService(readSavedStyles, KeyValueStore.KeyValueStore, store);
			return () => read;
		}),
	);
}

/**
 * Keeps a generated style as a card of its own (REQ-604-1): its picture goes to OPFS first, then
 * the card joins the list. A failed list write takes the picture back out, so no file is left
 * without a card. Answers with the new style's id, for the composer to choose it.
 */
export const saveStyle = Effect.fn('saveStyle')(function* (
	style: typeof SaveStyleInputSchema.Type,
) {
	const assets = yield* AssetStore;
	const id = yield* (yield* Ids).next;
	// Under the pictures' lock: the sweep for unused pictures (#1100) must not take the picture
	// between its write and the card that names it.
	yield* assets.exclusive(
		Effect.gen(function* () {
			const picture =
				style.picture === undefined
					? undefined
					: yield* assets
							.put(pictureBlob(style.picture))
							.pipe(Effect.mapError(() => new SavedStyleStorageError()));
			const saved: SavedStyle = {
				id,
				name: style.name,
				description: style.description,
				...(picture !== undefined && { picture }),
			};
			yield* writeSavedStyles([...(yield* readSavedStyles), saved]).pipe(
				Effect.tapError(() =>
					picture === undefined ? Effect.void : Effect.ignore(assets.remove(picture)),
				),
			);
		}),
	);
	return id;
});

/**
 * Removes a saved style's card, then its picture (REQ-604-4). Comics made in it keep their own
 * copy of the description, so none of them changes. A picture that can't be deleted stays
 * behind unseen, which is better than a card without its picture.
 */
export const deleteStyle = Effect.fn('deleteStyle')(function* (id: string) {
	const styles = yield* readSavedStyles;
	const removed = styles.find((style) => style.id === id);
	yield* writeSavedStyles(styles.filter((style) => style.id !== id));
	if (removed?.picture !== undefined) {
		yield* Effect.ignore((yield* AssetStore).remove(removed.picture));
	}
});

/** Saves a generated style (REQ-604-1); see `saveStyle`. */
export class SaveStyle extends Command.Service<SaveStyle>()('tusch/comics/SaveStyle', {
	args: { style: SaveStyleInputSchema },
	success: Schema.String,
	error: SavedStyleStorageError,
	invalidates: () => [StylesTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<AssetStore | Ids | KeyValueStore.KeyValueStore>();
			return ({ style }) => saveStyle(style).pipe(Effect.provideContext(services));
		}),
	);
}

/** Deletes a saved style (REQ-604-4); see `deleteStyle`. */
export class DeleteStyle extends Command.Service<DeleteStyle>()('tusch/comics/DeleteStyle', {
	args: { id: Schema.String },
	success: Schema.Void,
	error: SavedStyleStorageError,
	invalidates: () => [StylesTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<AssetStore | KeyValueStore.KeyValueStore>();
			return ({ id }) => deleteStyle(id).pipe(Effect.provideContext(services));
		}),
	);
}
