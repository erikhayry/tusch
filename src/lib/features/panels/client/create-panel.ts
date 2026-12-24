// Adding a panel from the storyboard: the server writes it with the key and models saved in
// Settings, then one domain command puts it in the comic (REQ-445).
import { Effect, Schema, Struct } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { TuschApi } from '#lib/api/tusch-api.ts';
import {
	ComicNotFoundError,
	ComicRepository,
} from '#lib/features/comics/client/comic-repository.ts';
import { insertPanel } from '#lib/features/comics/client/panel-commands.ts';
import {
	GenerationFailure,
	toGenerationFailure,
} from '#lib/features/comics/client/generation-failure.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { PanelPlaceSchema } from '#lib/features/pages/contracts/pages.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';

/** Writes a panel at `index` and keeps it; the comic's request runs until it answers. */
export class CreatePanel extends Command.Service<CreatePanel>()('tusch/panels/CreatePanel', {
	args: {
		comicId: Schema.String,
		index: Schema.Int,
		/** What should happen in the panel; empty asks for nothing in particular (REQ-445-3). */
		instruction: Schema.String,
		/** The empty slot it was asked for, on page mode's canvas. */
		place: Schema.optional(PanelPlaceSchema),
	},
	success: Schema.Struct({ panelId: Schema.String }),
	error: GenerationFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const httpClient = yield* HttpClient.HttpClient;
			// The library comes from the root, captured once, like the client.
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* HttpApiClient.group(TuschApi, {
				group: 'comics',
				httpClient,
				baseUrl: location.origin,
			});
			return ({ comicId, index, instruction, place }) =>
				Effect.gen(function* () {
					const comic = (yield* (yield* ComicRepository).all).find(({ id }) => id === comicId);
					if (!comic) {
						return yield* new ComicNotFoundError({ comicId });
					}
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					const made = yield* api.panel({
						payload: {
							comicId,
							index,
							panels: comic.panels.map((panel) => ({
								...Struct.omit(panel, ['image', 'imageCropIds', 'previousImage']),
								hasImage: panel.image !== undefined,
							})),
							...(instruction.trim() !== '' && { instruction: instruction.trim() }),
							...(comic.instructions && { comicInstructions: comic.instructions }),
							...(globalInstructions !== '' && { globalInstructions }),
						},
					});
					yield* insertPanel(comicId, made.panel, index, place);
					return { panelId: made.panel.id };
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
