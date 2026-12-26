// The crop inspector's actions (docs/v2/ux-proposal.md, "Cast"): Fix crop asks the AI for new
// boxes and cuts the crops here; Undo fix and Not this character are local only.
import { Effect, Schema, Struct } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import { Command } from 'effect/ui';
import { TuschApi } from '#lib/api/tusch-api.ts';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import { CharacterImageNotFoundError } from '#lib/features/comics/client/character-commands.ts';
import {
	ComicNotFoundError,
	ComicRepository,
} from '#lib/features/comics/client/comic-repository.ts';
import {
	GenerationFailure,
	toGenerationFailure,
} from '#lib/features/comics/client/generation-failure.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { CharacterBoxesSchema } from '#lib/types/comic.ts';
import { removeMark, saveCropFix, undoCropFix } from './workflows/character-crops';

const CropArgs = { comicId: Schema.String, characterId: Schema.String, imageId: Schema.String };

/** What the crop workflows need from the root, captured once per command. */
type CropServices = AssetStore | ComicRepository | ImageCrop | Ids;

/** The crop wasn't changed: it is gone, or this browser refused the write. */
export class CropChangeFailure extends Schema.TaggedError<CropChangeFailure>()(
	'CropChangeFailure',
	{},
) {}

/** Fixes a character's crop with the AI (REQ-219-1); a second fix starts from the first (REQ-228-1). */
export class FixCharacterCrop extends Command.Service<FixCharacterCrop>()(
	'tusch/panels/FixCharacterCrop',
	{ args: CropArgs, error: GenerationFailure, invalidates: () => [ComicsTag] },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const httpClient = yield* HttpClient.HttpClient;
			const services = yield* Effect.context<CropServices>();
			const api = yield* HttpApiClient.group(TuschApi, {
				group: 'comics',
				httpClient,
				baseUrl: location.origin,
			});
			return ({ comicId, characterId, imageId }) =>
				Effect.gen(function* () {
					const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
					if (!comic) {
						return yield* new ComicNotFoundError({ comicId });
					}
					const character = comic.characters.find(({ id }) => id === characterId);
					const crop = character?.images.find(({ id }) => id === imageId);
					const panel = comic.panels.find(({ id }) => id === crop?.panelId);
					// The crops are cut from the variant they came from: portrait, else landscape.
					const source = panel?.image?.portrait ?? panel?.image?.landscape;
					if (!character || !crop || !source || source.src.startsWith('/')) {
						return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
					}
					const blob = yield* (yield* AssetStore).read(source.src);
					const bytes = new Uint8Array(yield* Effect.promise(() => blob.arrayBuffer()));
					const base64 = yield* Schema.encodeEffect(Schema.Uint8ArrayFromBase64)(bytes);
					const placed = source.characters?.find(({ id }) => id === characterId);
					const current = crop.boxes ?? (placed && Struct.pick(placed, ['head', 'full']));
					const boxes = yield* api.cropFix({
						payload: {
							character: Struct.omit(character, ['images']),
							image: `data:${blob.type || 'image/webp'};base64,${base64}`,
							width: source.width,
							height: source.height,
							...(current && { current }),
						},
					});
					yield* saveCropFix(comicId, characterId, imageId, blob, boxes);
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}

/** Goes back to the crop before its last fix (REQ-219-2). */
export class UndoCropFix extends Command.Service<UndoCropFix>()('tusch/panels/UndoCropFix', {
	args: CropArgs,
	error: CropChangeFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<CropServices>();
			return ({ comicId, characterId, imageId }) =>
				undoCropFix(comicId, characterId, imageId).pipe(
					Effect.mapError(() => new CropChangeFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}

/** Takes the panel out of the character's appearances (REQ-497-2). */
export class RemoveCharacterMark extends Command.Service<RemoveCharacterMark>()(
	'tusch/panels/RemoveCharacterMark',
	{ args: CropArgs, error: CropChangeFailure, invalidates: () => [ComicsTag] },
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<CropServices>();
			return ({ comicId, characterId, imageId }) =>
				removeMark(comicId, characterId, imageId).pipe(
					Effect.mapError(() => new CropChangeFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}

/**
 * Keeps a crop at boxes the user moved by keyboard in the crop inspector: cut here like a fix,
 * and like one it can be undone (REQ-219-2).
 */
export class SaveCropBox extends Command.Service<SaveCropBox>()('tusch/panels/SaveCropBox', {
	args: { ...CropArgs, boxes: CharacterBoxesSchema },
	error: CropChangeFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<CropServices>();
			return ({ comicId, characterId, imageId, boxes }) =>
				Effect.gen(function* () {
					const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
					const crop = comic?.characters
						.find(({ id }) => id === characterId)
						?.images.find(({ id }) => id === imageId);
					const panel = comic?.panels.find(({ id }) => id === crop?.panelId);
					const source = panel?.image?.portrait ?? panel?.image?.landscape;
					if (!source || source.src.startsWith('/')) {
						return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
					}
					const blob = yield* (yield* AssetStore).read(source.src);
					yield* saveCropFix(comicId, characterId, imageId, blob, boxes);
				}).pipe(
					Effect.mapError(() => new CropChangeFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
