// Making a comic from the composer: the server writes and draws it with the key and models
// saved in Settings, then the workflow keeps it in this browser (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { CreateComicInputSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { notifyIfHidden } from '#lib/client/notifications.ts';
import { m } from '#lib/paraglide/messages.js';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ImageCrop } from '#lib/client/crop.ts';
import type { Ids } from '#lib/client/ids.ts';
import { comicsApi, panelImagePayload } from '#lib/features/panels/client/panel-image-request.ts';
import { savePanelImage } from '#lib/features/panels/client/workflows/save-panel-image.ts';
import type { Comic } from '#lib/types/comic.ts';
import type { ComicRepository } from './comic-commands';
import { GenerationFailure, toGenerationFailure } from './generation-failure';
import { ComicsTag } from './list-comics';
import { comicNamed } from './comic-named';
import { episodeCharacters, episodePanels, groupKeyOf } from './series';
import { saveNewComic } from './workflows/save-new-comic';

/**
 * Makes a comic and keeps it; answers with its id once the library has it. A quick strip is
 * kept first, then its panels are drawn, so a failed image never loses the strip.
 */
export class CreateComic extends Command.Service<CreateComic>()('tusch/comics/CreateComic', {
	args: {
		input: CreateComicInputSchema,
		/** The comic this one is the next episode of, whose characters it keeps (REQ-499). */
		episodeOf: Schema.optionalKey(Schema.String),
	},
	success: Schema.String,
	error: GenerationFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and its files come from the root, captured once, like the client.
			const services = yield* Effect.context<
				AssetStore | ComicRepository | ImageCrop | Ids | KeyValueStore.KeyValueStore
			>();
			const api = yield* comicsApi;
			/**
			 * A quick strip's panel images, each a portrait one, all at once (REQ-583-2). A panel
			 * whose image fails keeps the strip: it stays without one, and the workspace marks it
			 * (REQ-583-4). Cancelling still stops them all.
			 */
			const drawStrip = (comic: Comic, globalInstructions: string) =>
				Effect.forEach(
					comic.panels,
					(panel) =>
						Effect.result(
							api
								.panelImage({
									payload: {
										...panelImagePayload(comic, panel, globalInstructions),
										instructions: '',
										imageFormat: 'portrait',
									},
								})
								.pipe(
									Effect.flatMap((made) =>
										savePanelImage(comic.id, panel.id, made.image, made.characterLooks),
									),
								),
						),
					{ concurrency: 'unbounded', discard: true },
				);
			return ({ input, episodeOf }) =>
				Effect.gen(function* () {
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					const earlier = episodeOf === undefined ? undefined : yield* comicNamed(episodeOf);
					const { comic: made } = yield* api.create({
						payload: {
							...input,
							...(globalInstructions !== '' && { globalInstructions }),
							...(earlier && {
								previousCharacters: episodeCharacters(earlier),
								// Only a continued story follows on from the earlier panels (REQ-499-5).
								...(input.storyKind === 'continue' && { previousPanels: episodePanels(earlier) }),
							}),
						},
					});
					// The next episode joins the earlier comic's series, or starts one with it (REQ-533).
					const comic = earlier ? { ...made, groupId: groupKeyOf(earlier) } : made;
					yield* saveNewComic(comic);
					if (comic.layout === 'strip') {
						yield* drawStrip(comic, globalInstructions);
					}
					// Saved first, so the notification never names a comic the library lacks.
					yield* notifyIfHidden(m.notifyComicReady(), comic.title);
					return comic.id;
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
