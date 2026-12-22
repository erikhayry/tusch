// What a panel image request sends, from the comic as stored. The stage's Generate drawer and
// a quick strip, which draws its panels as soon as it is written (REQ-583), both send it.
import { Effect, Schema, Struct } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import { TuschApi } from '#lib/api/tusch-api.ts';
import type { CreatePanelImageInput } from '#lib/features/panels/contracts/create-panel-image.ts';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { Comic, Panel, PanelImageAsset, ResponsivePanelImage } from '#lib/types/comic.ts';

/** The comics group of the typed API client, at this page's origin. */
export const comicsApi = Effect.gen(function* () {
	const httpClient = yield* HttpClient.HttpClient;
	return yield* HttpApiClient.group(TuschApi, {
		group: 'comics',
		httpClient,
		baseUrl: location.origin,
	});
});

/** A stored image as the AI gets it: the file, as a data URL. */
export const asDataUrl = Effect.fn('asDataUrl')(function* (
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

/** The current image, for "Use current image as a starting point". */
export const currentImage = (image: ResponsivePanelImage | undefined) =>
	asDataUrl(image?.portrait ?? image?.landscape);

/** A panel as the prompts get it: what it shows and says, and where and when it is set. */
export const panelPrompt = (panel: Panel) =>
	Struct.pick(panel, [
		'id',
		'visualDescription',
		'captions',
		'dialogue',
		'place',
		'year',
		'season',
		'timeOfDay',
	]);

/** The part of a panel image request that comes from the comic and the panel. */
export const panelImagePayload = (
	comic: Comic,
	panel: Panel,
	globalInstructions: string,
): Omit<CreatePanelImageInput, 'instructions'> => ({
	panel: panelPrompt(panel),
	comicId: comic.id,
	style: comic.style,
	...(comic.customStyle !== undefined && { customStyle: comic.customStyle }),
	...(comic.instructions && { comicInstructions: comic.instructions }),
	// A kids comic's picture is drawn from the child's words alone: only the characters in the
	// panel, and no instructions from Settings (docs/v2/ux-proposal.md, "Kids mode").
	characters: (comic.kids
		? comic.characters.filter(({ id }) => panel.characterIds?.includes(id))
		: comic.characters
	).map((character) => Struct.omit(character, ['images'])),
	...(globalInstructions !== '' && !comic.kids && { globalInstructions }),
	...(comic.kids && { kids: true }),
});
