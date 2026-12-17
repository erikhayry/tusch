import { Effect, Schema } from 'effect';
import type { Comic, ImageVariant, ResponsivePanelImage } from '#lib/types/comic.ts';
import { addComic } from '../comic-commands';
import { runAssetWorkflow, type Stage } from './asset-workflow';

/** The server sent a picture that isn't base64: nothing of it can be stored. */
export class UnreadableImageError extends Schema.TaggedError<UnreadableImageError>()(
	'UnreadableImageError',
	{},
) {}

const VARIANTS: ReadonlyArray<ImageVariant> = ['portrait', 'landscape'];

/** A picture the server sent as base64, as a file. */
export const imageBlob = Effect.fn('imageBlob')(function* (base64: string) {
	const bytes = yield* Schema.decodeUnknownEffect(Schema.Uint8ArrayFromBase64)(base64).pipe(
		Effect.mapError(() => new UnreadableImageError()),
	);
	return new Blob([new Uint8Array(bytes)], { type: 'image/webp' });
});

/** Stores each variant the server sent as base64 and puts the stored file's name in its place. */
export const storeImage = Effect.fn('storeImage')(function* (
	image: ResponsivePanelImage,
	stage: Stage,
) {
	let stored = image;
	for (const variant of VARIANTS) {
		const asset = image[variant];
		if (asset) {
			const name = yield* stage(yield* imageBlob(asset.src));
			stored = { ...stored, [variant]: { ...asset, src: name } };
		}
	}
	return stored;
});

/**
 * Keeps a comic the server made: its cover goes into OPFS, then one write adds the comic
 * (REQ-025). If that write fails, the stored cover is deleted again.
 */
export const saveNewComic = (comic: Comic) =>
	runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const cover = comic.cover ? yield* storeImage(comic.cover, stage) : undefined;
			yield* addComic(cover ? { ...comic, cover } : comic);
		}),
	);
