// Making a panel image from the stage: the server draws it with the key and models saved in
// Settings, then the workflow keeps it in this browser (docs/rules/forms.md).
import { Effect, Schema, Struct } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { TuschApi } from '#lib/api/tusch-api.ts';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import { notifyIfHidden } from '#lib/client/notifications.ts';
import {
	ComicNotFoundError,
	ComicRepository,
	PanelNotFoundError,
} from '#lib/features/comics/client/comic-commands.ts';
import {
	GenerationFailure,
	toGenerationFailure,
} from '#lib/features/comics/client/generation-failure.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import {
	type ImageVariant,
	ImageVariantSchema,
	type PanelImageAsset,
	type ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { savePanelImage, savePanelVariant } from './workflows/save-panel-image';

/** What the user asks for in the Generate drawer. */
const PanelImageRequestSchema = Schema.Struct({
	comicId: Schema.String,
	panelId: Schema.String,
	instructions: Schema.String,
	/** "Use current image as a starting point" (REQ-354-2). */
	useCurrentImage: Schema.Boolean,
	/** Set to make only the variant the image lacks, drawn to match the other (REQ-279-1). */
	variant: Schema.NullOr(ImageVariantSchema),
	/** A photo attached for this request only, as a data URL; never stored (REQ-354). */
	photo: Schema.NullOr(Schema.String),
	/** The crop chosen for each character's reference (REQ-100-2). */
	references: Schema.Array(Schema.Struct({ characterId: Schema.String, imageId: Schema.String })),
});

/** What came back: everything asked for, or all but `failedVariant` (REQ-103-3). */
const PanelImageMadeSchema = Schema.Struct({ failedVariant: Schema.NullOr(ImageVariantSchema) });

/** A stored image as the AI gets it: the file, as a data URL. */
const asDataUrl = Effect.fn('asDataUrl')(function* (
	asset: Pick<PanelImageAsset, 'src'> | undefined,
) {
	const src = asset?.src;
	// A bundled picture has no stored file to send.
	if (!src || src.startsWith('/')) {
		return undefined;
	}
	const blob = yield* (yield* AssetStore).read(src);
	const bytes = new Uint8Array(yield* Effect.promise(() => blob.arrayBuffer()));
	const base64 = yield* Schema.encodeEffect(Schema.Uint8ArrayFromBase64)(bytes);
	return `data:${blob.type || 'image/webp'};base64,${base64}`;
});

const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';

/** The current image, for "Use current image as a starting point". */
const currentImage = (image: ResponsivePanelImage | undefined) =>
	asDataUrl(image?.portrait ?? image?.landscape);

/** Makes a panel's image and keeps it; the comic's request runs until it answers. */
export class CreatePanelImage extends Command.Service<CreatePanelImage>()(
	'tusch/panels/CreatePanelImage',
	{
		args: { request: PanelImageRequestSchema },
		success: PanelImageMadeSchema,
		error: GenerationFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const httpClient = yield* HttpClient.HttpClient;
			// The library and its files come from the root, captured once, like the client.
			const services = yield* Effect.context<
				AssetStore | ComicRepository | ImageCrop | Ids | KeyValueStore.KeyValueStore
			>();
			const api = yield* HttpApiClient.group(TuschApi, {
				group: 'comics',
				httpClient,
				baseUrl: location.origin,
			});
			return ({
				request: { comicId, panelId, instructions, useCurrentImage, variant, photo, references },
			}) =>
				Effect.gen(function* () {
					const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
					if (!comic) {
						return yield* new ComicNotFoundError({ comicId });
					}
					const index = comic.panels.findIndex(({ id }) => id === panelId);
					const panel = comic.panels[index];
					if (!panel) {
						return yield* new PanelNotFoundError({ comicId, panelId });
					}
					const body = m.notifyPanelBody({
						title: comic.title,
						panel: m.panelNumber({ number: index + 1 }),
					});
					const href = AppRoute.Panel.href({ params: { comicId, panelId } });
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					const image = useCurrentImage ? yield* currentImage(panel.image) : undefined;
					// The variant there is, so the new one shows the same picture (REQ-279-1).
					const existingImage = variant
						? yield* asDataUrl(panel.image?.[other(variant)])
						: undefined;
					// Each chosen crop's full body, named, so the prompt says whose look it shows
					// (REQ-412-1). A crop gone since it was chosen, or a bundled one, sends nothing.
					const characterReferences = yield* Effect.forEach(
						references,
						({ characterId, imageId }) =>
							Effect.gen(function* () {
								const character = comic.characters.find(({ id }) => id === characterId);
								const crop = character?.images.find(({ id }) => id === imageId);
								const image = crop ? yield* asDataUrl(crop.full) : undefined;
								return character && image
									? [{ characterId, characterName: character.name, image }]
									: [];
							}),
					).pipe(Effect.map((all) => all.flat()));
					const made = yield* api
						.panelImage({
							payload: {
								panel: Struct.pick(panel, [
									'id',
									'visualDescription',
									'captions',
									'dialogue',
									'place',
									'year',
									'season',
									'timeOfDay',
								]),
								comicId,
								style: comic.style,
								...(comic.customStyle !== undefined && { customStyle: comic.customStyle }),
								...(comic.instructions && { comicInstructions: comic.instructions }),
								characters: comic.characters.map((character) => Struct.omit(character, ['images'])),
								instructions,
								...(globalInstructions !== '' && { globalInstructions }),
								...(image && { image, includeImage: true }),
								imageFormat: variant ?? comic.imageFormat ?? 'both',
								...(existingImage && { existingImage }),
								...(photo !== null && { photoImage: photo }),
								...(characterReferences.length > 0 && { characterReferences }),
							},
						})
						.pipe(
							Effect.tap((made) =>
								variant
									? savePanelVariant(comicId, panelId, variant, made.image)
									: savePanelImage(comicId, panelId, made.image, made.characterLooks),
							),
							// A failure tells a hidden tab too; a cancel isn't one (REQ-92-2).
							Effect.tapError(() => notifyIfHidden(m.notifyPanelImageFailed(), body, href)),
						);
					// Saved first, so the notification never names an image the comic lacks.
					yield* notifyIfHidden(m.notifyPanelImageReady(), body, href);
					return { failedVariant: made.failedVariant ?? null };
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
