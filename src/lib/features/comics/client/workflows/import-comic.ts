// Import: a comic file becomes a new copy in the library, with its own id and its own stored
// images, so deleting either copy never removes the other's files (REQ-493). Nothing is saved
// when the file is refused.
import { Effect, Schema, Struct } from 'effect';
import { Ids } from '#lib/client/ids.ts';
import {
	COMIC_FILE_FORMAT,
	COMIC_FILE_VERSION,
	ImportComicFailure,
	type ImportFailureReason,
} from '#lib/features/comics/contracts/comic-file.ts';
import type { CharacterImage, Comic, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';
import { addComic } from '../comic-commands';
import { ComicRepository } from '../comic-repository';
import { StoredComicSchema, withSlots } from '../comic-persistence';
import { runAssetWorkflow, type Stage } from './asset-workflow';

const refuse = (reason: ImportFailureReason) => new ImportComicFailure({ reason });

/** Enough of the envelope to tell a Tusch file and its version apart. */
const EnvelopeSchema = Schema.Struct({
	format: Schema.Literal(COMIC_FILE_FORMAT),
	version: Schema.Number,
});

/** The whole file this version reads; v1 wrote the same, with either page format. */
const ComicFileSchema = Schema.Struct({
	format: Schema.Literal(COMIC_FILE_FORMAT),
	version: Schema.Literal(COMIC_FILE_VERSION),
	comic: StoredComicSchema,
});

const decodeJson = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown));
const decodeEnvelope = Schema.decodeUnknownEffect(EnvelopeSchema);
const decodeFile = Schema.decodeUnknownEffect(ComicFileSchema);
const decodeBase64 = Schema.decodeUnknownEffect(Schema.Uint8ArrayFromBase64);

/** Checks in the order the user can act on: the format, then the version, then the content. */
export const readComicFile = Effect.fn('readComicFile')(function* (text: string) {
	const json = yield* decodeJson(text).pipe(Effect.mapError(() => refuse('notComicFile')));
	const { version } = yield* decodeEnvelope(json).pipe(
		Effect.mapError(() => refuse('notComicFile')),
	);
	if (version > COMIC_FILE_VERSION) {
		return yield* refuse('newerVersion');
	}
	const file = yield* decodeFile(json).pipe(Effect.mapError(() => refuse('damaged')));
	return withSlots(file.comic);
});

const DATA_URL = /^data:([^;,]*);base64,(.*)$/s;

/** An image the file carries: only a base64 data URL is one (the export writes them). */
const blobOf = Effect.fn('blobOf')(function* (src: string) {
	const [, type = '', base64 = ''] = DATA_URL.exec(src) ?? [];
	if (!DATA_URL.test(src)) {
		return yield* refuse('damaged');
	}
	const bytes = yield* decodeBase64(base64).pipe(Effect.mapError(() => refuse('damaged')));
	return new Blob([new Uint8Array(bytes)], { type: type === '' ? 'image/webp' : type });
});

type StoreSource = (src: string) => Effect.Effect<string, ImportComicFailure>;

/** Every image of the comic with `map` applied to its file; the rest kept as it is. */
const mapImages = Effect.fn('mapImages')(function* (comic: Comic, map: StoreSource) {
	const asset = <V extends { readonly src: string }>(variant: V) =>
		Effect.map(map(variant.src), (src) => ({ ...variant, src }));
	const picture = (image: ResponsivePanelImage) =>
		Effect.gen(function* () {
			const portrait = image.portrait ? yield* asset(image.portrait) : undefined;
			const landscape = image.landscape ? yield* asset(image.landscape) : undefined;
			return {
				alt: image.alt,
				...(portrait && { portrait }),
				...(landscape && { landscape }),
			} satisfies ResponsivePanelImage;
		});
	const crops = (pair: Pick<CharacterImage, 'head' | 'full'>) =>
		Effect.gen(function* () {
			return { head: yield* asset(pair.head), full: yield* asset(pair.full) };
		});
	const panel = (item: Panel) =>
		Effect.gen(function* () {
			const image = item.image ? yield* picture(item.image) : undefined;
			const previous = item.previousImage ? yield* picture(item.previousImage.image) : undefined;
			return {
				...item,
				...(image && { image }),
				...(previous &&
					item.previousImage && {
						previousImage: { ...item.previousImage, image: previous },
					}),
			} satisfies Panel;
		});
	const cover = comic.cover ? yield* picture(comic.cover) : undefined;
	const previousCover = comic.previousCover ? yield* picture(comic.previousCover) : undefined;
	const panels = yield* Effect.forEach(comic.panels, panel);
	const characters = yield* Effect.forEach(comic.characters, (character) =>
		Effect.map(
			Effect.forEach(character.images, (image) =>
				Effect.gen(function* () {
					const current = yield* crops(image);
					const previous = image.previous ? yield* crops(image.previous) : undefined;
					return { ...image, ...current, ...(previous && { previous }) } satisfies CharacterImage;
				}),
			),
			(images) => ({ ...character, images }),
		),
	);
	return {
		...comic,
		...(cover && { cover }),
		...(previousCover && { previousCover }),
		panels,
		characters,
	} satisfies Comic;
});

/**
 * Gives the comic a new id and every panel a new one, and points its character images and
 * pages at them. Other ids only have to be unique within the comic. An imported comic stands
 * alone: the link to the series it came from is dropped (REQ-533).
 */
export const asCopy = Effect.fn('asCopy')(function* (comic: Comic) {
	const ids = yield* Ids;
	const comicId = yield* ids.next;
	const renewed = new Map<string, string>();
	for (const panel of comic.panels) {
		renewed.set(panel.id, yield* ids.next);
	}
	const idOf = (panelId: string) => renewed.get(panelId) ?? panelId;
	return {
		...Struct.omit(comic, ['groupId']),
		id: comicId,
		panels: comic.panels.map((panel) => ({ ...panel, id: idOf(panel.id) })),
		...(comic.pages && {
			pages: comic.pages.map((page) => ({
				...page,
				slots: page.slots.map((slot) => (slot === null ? null : idOf(slot))),
				side: page.side.map(idOf),
			})),
		}),
		characters: comic.characters.map((character) => ({
			...character,
			images: character.images.map((image) => ({ ...image, panelId: idOf(image.panelId) })),
		})),
	} satisfies Comic;
});

/** The comic with the images its file carries stored in this browser. */
export const storeImages = (comic: Comic, stage: Stage) =>
	mapImages(comic, (src) =>
		Effect.flatMap(blobOf(src), (blob) =>
			stage(blob).pipe(Effect.mapError(() => refuse('noStorage'))),
		),
	);

/**
 * Reads a comic file and adds it as a new copy: its images go into OPFS, then one write adds
 * the comic (REQ-025). A full disk refuses it with nothing kept (REQ-493-6).
 */
export const importComic = Effect.fn('importComic')(
	function* (text: string) {
		const comic = yield* readComicFile(text);
		const had = (yield* (yield* ComicRepository).all).some(({ id }) => id === comic.id);
		const comicId = yield* runAssetWorkflow((stage) =>
			Effect.gen(function* () {
				const copy = yield* asCopy(yield* storeImages(comic, stage));
				yield* addComic(copy);
				return copy.id;
			}),
		);
		return { comicId, copy: had };
	},
	Effect.catchTag('ComicStorageError', () => Effect.fail(refuse('noStorage'))),
);
