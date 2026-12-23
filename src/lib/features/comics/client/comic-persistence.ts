import { Context, Effect, Layer, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import {
	ComicFields,
	ComicSchema,
	PANELS_PER_LAYOUT,
	PageLayoutSchema,
	type Comic,
	type ComicPage,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { isUnchangedExample } from './bundled-examples';

/** v1 wrote these keys; v2 keeps them, so v1's comics open unchanged. */
export const COMICS_KEY = 'comics_db';
/** Where a snapshot that fails to decode is kept, so nothing the user made is lost (REQ-026). */
export const INVALID_COMICS_KEY = `${COMICS_KEY}_invalid`;

/** Version 2 stores each page's slots and side (REQ-593). */
const COMIC_SNAPSHOT_VERSION = 2;

const ComicSnapshotSchema = Schema.Struct({
	version: Schema.Literal(COMIC_SNAPSHOT_VERSION),
	comics: Schema.Array(ComicSchema),
});

/** Version 1: a page only named its layout, and the panels filled the pages in order. */
const V1ComicSchema = Schema.Struct({
	...ComicFields,
	pages: Schema.optionalKey(Schema.Array(Schema.Struct({ layout: PageLayoutSchema }))),
});
const V1SnapshotSchema = Schema.Struct({
	version: Schema.Literal(1),
	comics: Schema.Array(Schema.Union([ComicSchema, V1ComicSchema])),
});

/** Before snapshots had a version: an array of `[id, comic]` pairs. */
const UnversionedSnapshotSchema = Schema.Array(Schema.Tuple([Schema.String, ComicSchema]));

const StoredSnapshotSchema = Schema.Union([
	ComicSnapshotSchema,
	V1SnapshotSchema,
	UnversionedSnapshotSchema,
]);
type StoredSnapshot = typeof StoredSnapshotSchema.Type;

const decodeStored = Schema.decodeUnknownEffect(Schema.fromJsonString(StoredSnapshotSchema));
const encodeSnapshot = Schema.encodeEffect(Schema.fromJsonString(ComicSnapshotSchema));

/** The stored comics could not be read or written. */
export class ComicStorageError extends Schema.TaggedError<ComicStorageError>()(
	'ComicStorageError',
	{ operation: Schema.Literals(['read', 'write']) },
) {}

/** The stored snapshot is not one any version of Tusch wrote. */
export class ComicSnapshotDecodeError extends Schema.TaggedError<ComicSnapshotDecodeError>()(
	'ComicSnapshotDecodeError',
	{ reason: Schema.String },
) {}

/** v1's pages, filled in the order v1 used, so no panel moves (snapshot version 1). */
function pagesFromLayouts(
	panels: Comic['panels'],
	layouts: ReadonlyArray<{ readonly layout: ComicPage['layout'] }>,
): ComicPage[] {
	const pages: ComicPage[] = [];
	let start = 0;
	while (start < panels.length) {
		const layout = layouts[pages.length]?.layout ?? 'one';
		const cells = PANELS_PER_LAYOUT[layout];
		pages.push({
			layout,
			slots: Array.from({ length: cells }, (_, slot) => panels[start + slot]?.id ?? null),
			side: [],
		});
		start += cells;
	}
	return pages;
}

/**
 * Old data stored the one generated file as both variants. It is read as portrait only
 * (REQ-103-2); new images never share a file.
 */
function withoutSharedLandscape(image: ResponsivePanelImage): ResponsivePanelImage {
	if (image.portrait && image.landscape?.src === image.portrait.src) {
		return { portrait: image.portrait, alt: image.alt };
	}
	return image;
}

function normalized(comic: Comic): Comic {
	const panels = comic.panels.map((panel) =>
		panel.image ? { ...panel, image: withoutSharedLandscape(panel.image) } : panel,
	);
	return {
		...comic,
		...(comic.cover && { cover: withoutSharedLandscape(comic.cover) }),
		panels,
	};
}

/**
 * A comic as any version of Tusch stored or exported it: with each page's slots, or with
 * only its layout, as version 1 had (REQ-593). `withSlots` reads either as today's.
 */
export const StoredComicSchema = Schema.Union([ComicSchema, V1ComicSchema]);
type StoredComic = typeof StoredComicSchema.Type;

/** A comic in a version 1 snapshot that was already saved with slots. */
function hasSlots(comic: StoredComic): comic is Comic {
	return comic.pages === undefined || comic.pages.every((page) => 'slots' in page);
}

/**
 * A comic of any version with each page's slots, filled as v1 filled them. An imported file
 * needs only this: its images are data URLs, and two the same are still two pictures.
 */
export const withSlots = (comic: StoredComic): Comic =>
	hasSlots(comic) ? comic : { ...comic, pages: pagesFromLayouts(comic.panels, comic.pages ?? []) };

/** The comics in a stored snapshot of any version, and whether it needs writing again. */
function comicsOf(snapshot: StoredSnapshot): { comics: Comic[]; upgraded: boolean } {
	if (!('version' in snapshot)) {
		return { comics: snapshot.map(([, comic]) => normalized(comic)), upgraded: true };
	}
	if (snapshot.version === 1) {
		return { comics: snapshot.comics.map((comic) => normalized(withSlots(comic))), upgraded: true };
	}
	return { comics: snapshot.comics.map(normalized), upgraded: false };
}

/**
 * Reads a stored snapshot of any version Tusch wrote. Exported for the fixture tests; the
 * app reads through `ComicPersistence`.
 */
export const decodeComicSnapshot = Effect.fn('decodeComicSnapshot')(function* (raw: string) {
	const snapshot = yield* decodeStored(raw).pipe(
		Effect.mapError((error) => new ComicSnapshotDecodeError({ reason: error.message })),
	);
	return comicsOf(snapshot);
});

/** The comics as the current snapshot version stores them. */
export const encodeComicSnapshot = (comics: ReadonlyArray<Comic>) =>
	encodeSnapshot({ version: COMIC_SNAPSHOT_VERSION, comics }).pipe(Effect.orDie);

/** Reads and writes the comic snapshot in `comics_db`. */
export class ComicPersistence extends Context.Service<
	ComicPersistence,
	{
		/**
		 * The stored comics. A snapshot that fails to decode is kept under
		 * `comics_db_invalid` and the library starts empty (REQ-026); an older version is
		 * written again in the current one, and so is a snapshot that held v1's unchanged
		 * example comics, without them.
		 */
		readonly load: Effect.Effect<ReadonlyArray<Comic>, ComicStorageError>;
		readonly save: (comics: ReadonlyArray<Comic>) => Effect.Effect<void, ComicStorageError>;
	}
>()('tusch/comics/ComicPersistence') {
	static readonly layer = Layer.effect(
		ComicPersistence,
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;

			const save = Effect.fn('ComicPersistence.save')(function* (comics: ReadonlyArray<Comic>) {
				const serialized = yield* encodeComicSnapshot(comics);
				yield* store
					.set(COMICS_KEY, serialized)
					.pipe(Effect.mapError(() => new ComicStorageError({ operation: 'write' })));
			});

			const load = Effect.gen(function* () {
				const raw = yield* store
					.get(COMICS_KEY)
					.pipe(Effect.mapError(() => new ComicStorageError({ operation: 'read' })));
				if (raw === undefined) {
					return [];
				}
				return yield* decodeComicSnapshot(raw).pipe(
					Effect.flatMap(({ comics: stored, upgraded }) => {
						// v1's examples a visitor never changed go (REQ-326-2); a changed one stays.
						const comics = stored.filter((comic) => !isUnchangedExample(comic));
						return upgraded || comics.length !== stored.length
							? Effect.as(save(comics), comics)
							: Effect.succeed(comics);
					}),
					Effect.catchTag('ComicSnapshotDecodeError', (error) =>
						Effect.gen(function* () {
							yield* Effect.logWarning(
								`Stored comics are invalid (${error.reason}); keeping a copy and starting empty`,
							);
							yield* store
								.set(INVALID_COMICS_KEY, raw)
								.pipe(Effect.mapError(() => new ComicStorageError({ operation: 'write' })));
							yield* save([]);
							return [];
						}),
					),
				);
			}).pipe(Effect.withSpan('ComicPersistence.load'));

			return ComicPersistence.of({ load, save });
		}),
	);
}
