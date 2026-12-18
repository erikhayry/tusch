// Making a comic from the composer: the server writes and draws it with the key and models
// saved in Settings, then the workflow keeps it in this browser (docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { TuschApi } from '#lib/api/tusch-api.ts';
import { CreateComicInputSchema } from '#lib/features/comics/contracts/create-comic.ts';
import { notifyIfHidden } from '#lib/client/notifications.ts';
import { m } from '#lib/paraglide/messages.js';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ComicRepository } from './comic-commands';
import { GenerationFailure, toGenerationFailure } from './generation-failure';
import { ComicsTag } from './list-comics';
import { saveNewComic } from './workflows/save-new-comic';

/** Makes a comic and keeps it; answers with its id once the library has it. */
export class CreateComic extends Command.Service<CreateComic>()('tusch/comics/CreateComic', {
	args: { input: CreateComicInputSchema },
	success: Schema.String,
	error: GenerationFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const httpClient = yield* HttpClient.HttpClient;
			// The library and its files come from the root, captured once, like the client.
			const services = yield* Effect.context<
				AssetStore | ComicRepository | KeyValueStore.KeyValueStore
			>();
			const api = yield* HttpApiClient.group(TuschApi, {
				group: 'comics',
				httpClient,
				baseUrl: location.origin,
			});
			return ({ input }) =>
				Effect.gen(function* () {
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					const { comic } = yield* api.create({
						payload: { ...input, ...(globalInstructions !== '' && { globalInstructions }) },
					});
					yield* saveNewComic(comic);
					// Saved first, so the notification never names a comic the library lacks.
					yield* notifyIfHidden(m.notifyComicReady(), comic.title);
					return comic.id;
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
