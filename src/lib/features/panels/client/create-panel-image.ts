// Making a panel image from the stage: the server draws it with the key and models saved in
// Settings, then the workflow keeps it in this browser (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { toCoverPrompt } from '#lib/features/comics/contracts/create-cover-image.ts';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import { notifyIfHidden } from '#lib/client/notifications.ts';
import { changePanelText } from '#lib/features/comics/client/panel-commands.ts';
import {
	type ComicRepository,
	PanelNotFoundError,
} from '#lib/features/comics/client/comic-repository.ts';
import {
	GenerationFailure,
	toGenerationFailure,
} from '#lib/features/comics/client/generation-failure.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { COVER_ID, type Comic, type ImageVariant, ImageVariantSchema } from '#lib/types/comic.ts';
import { asDataUrl, comicsApi, currentImage, panelImagePayload } from './panel-image-request';
import { findComic, saveCoverImage, saveCoverVariant } from './workflows/save-cover-image';
import { savePanelImage, savePanelVariant } from './workflows/save-panel-image';

/** What the user asks for in the Generate drawer. */
const PanelImageRequestSchema = Schema.Struct({
	comicId: Schema.String,
	/** The panel's id, or `COVER_ID` for the cover. */
	panelId: Schema.String,
	instructions: Schema.String,
	/** "Use current image as a starting point" (REQ-354-2). */
	useCurrentImage: Schema.Boolean,
	/** Set to make only the variant the image lacks, drawn to match the other (REQ-279-1). */
	variant: Schema.NullOr(ImageVariantSchema),
	/** Photos attached for this request only, as data URLs; never stored (REQ-354, REQ-551). */
	photos: Schema.Array(Schema.String),
	/** The crop chosen for each character's reference (REQ-100-2). */
	references: Schema.Array(Schema.Struct({ characterId: Schema.String, imageId: Schema.String })),
	/**
	 * The scene as the answers to the AI's questions left it (#880): kept before the image is
	 * asked for, so this drawing and the next start from it.
	 */
	scene: Schema.optionalKey(Schema.String),
	/**
	 * Set when a comic in both formats draws the portrait alone (#882): its landscape is drawn
	 * from it once the user approves it.
	 */
	portraitOnly: Schema.optionalKey(Schema.Boolean),
});

type PanelImageRequest = typeof PanelImageRequestSchema.Type;

/** What came back: everything asked for, or all but `failedVariant` (REQ-103-3). */
const PanelImageMadeSchema = Schema.Struct({ failedVariant: Schema.NullOr(ImageVariantSchema) });

/** A chosen crop's full body with its character's name, or nothing when either is gone. */
const referenceOf = Effect.fn('referenceOf')(function* (
	comic: Comic,
	{ characterId, imageId }: { readonly characterId: string; readonly imageId: string },
) {
	const character = comic.characters.find(({ id }) => id === characterId);
	const crop = character?.images.find(({ id }) => id === imageId);
	const image = crop ? yield* asDataUrl(crop.full) : undefined;
	return character && image ? [{ characterId, characterName: character.name, image }] : [];
});

const other = (variant: ImageVariant): ImageVariant =>
	variant === 'portrait' ? 'landscape' : 'portrait';

/** Makes a panel's image or the cover and keeps it; the comic's request runs until it answers. */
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
			// The library and its files come from the root, captured once, like the client.
			const services = yield* Effect.context<
				AssetStore | ComicRepository | ImageCrop | Ids | KeyValueStore.KeyValueStore
			>();
			const api = yield* comicsApi;
			// The cover is made like a panel image, from what the comic is about (REQ-413-1).
			const drawCover = ({ comicId, instructions, useCurrentImage, variant }: PanelImageRequest) =>
				Effect.gen(function* () {
					const comic = yield* findComic(comicId);
					const href = AppRoute.Comic.href({ params: { comicId } });
					const globalInstructions = yield* readGlobalInstructions;
					const image = useCurrentImage ? yield* currentImage(comic.cover) : undefined;
					// The variant there is, so the new one shows the same picture (REQ-280-1). When its
					// file is gone there is nothing to match: no request, and nothing changes.
					const existingImage = variant
						? yield* asDataUrl(comic.cover?.[other(variant)]).pipe(
								Effect.catchTag('AssetNotFoundError', () => Effect.succeed(null)),
							)
						: undefined;
					if (existingImage === null) {
						return { failedVariant: null };
					}
					const made = yield* api
						.coverImage({
							payload: {
								comic: toCoverPrompt(comic),
								instructions,
								...(comic.customStyle !== undefined && { customStyle: comic.customStyle }),
								...(comic.instructions && { comicInstructions: comic.instructions }),
								// A kids cover is drawn from the child's words alone (#758).
								...(globalInstructions !== '' && !comic.kids && { globalInstructions }),
								...(image && { image, includeImage: true }),
								imageFormat: variant ?? comic.imageFormat ?? 'both',
								...(existingImage && { existingImage }),
								...(comic.kids && { kids: true }),
							},
						})
						.pipe(
							Effect.tap((made) =>
								variant
									? saveCoverVariant(comicId, variant, made.image)
									: saveCoverImage(comicId, made.image),
							),
							Effect.tapError(() => notifyIfHidden(m.notifyCoverFailed(), comic.title, href)),
						);
					yield* notifyIfHidden(m.notifyCoverReady(), comic.title, href);
					return { failedVariant: made.failedVariant ?? null };
				});
			const drawPanel = ({
				comicId,
				panelId,
				instructions,
				useCurrentImage,
				variant,
				photos,
				references,
				scene,
				portraitOnly,
			}: PanelImageRequest) =>
				Effect.gen(function* () {
					if (scene !== undefined) {
						yield* changePanelText(comicId, panelId, { _tag: 'SetScene', text: scene });
					}
					const comic = yield* findComic(comicId);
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
					const characterReferences = yield* Effect.forEach(references, (reference) =>
						referenceOf(comic, reference),
					).pipe(Effect.map((all) => all.flat()));
					// Each photo goes ahead in a request of its own, so each stays under Vercel's cap; the image
					// request only points to them. A photo that fails to go sends no image request (REQ-551).
					const photoIds = yield* Effect.forEach(photos, (photo) =>
						api.photo({ payload: { photo } }).pipe(Effect.map(({ fileId }) => fileId)),
					);
					const made = yield* api
						.panelImage({
							payload: {
								...panelImagePayload(comic, panel, globalInstructions),
								instructions,
								...(image && { image, includeImage: true }),
								imageFormat: variant ?? (portraitOnly ? 'portrait' : (comic.imageFormat ?? 'both')),
								...(existingImage && { existingImage }),
								...(photoIds.length > 0 && { photoIds }),
								...(characterReferences.length > 0 && { characterReferences }),
							},
						})
						.pipe(
							Effect.tap((made) => {
								if (variant) {
									return savePanelVariant(comicId, panelId, variant, made.image);
								}
								// A written comic's looks are the user's words, which an image never rewrites (REQ-524-7).
								const looks = comic.written ? [] : made.characterLooks;
								return savePanelImage(comicId, panelId, made.image, looks, portraitOnly === true);
							}),
							// A failure tells a hidden tab too; a cancel isn't one (REQ-92-2).
							Effect.tapError(() => notifyIfHidden(m.notifyPanelImageFailed(), body, href)),
						);
					// Saved first, so the notification never names an image the comic lacks.
					yield* notifyIfHidden(m.notifyPanelImageReady(), body, href);
					return { failedVariant: made.failedVariant ?? null };
				});
			return ({ request }) =>
				(request.panelId === COVER_ID ? drawCover(request) : drawPanel(request)).pipe(
					Effect.mapError(toGenerationFailure),
					Effect.provideContext(services),
				);
		}),
	);
}
