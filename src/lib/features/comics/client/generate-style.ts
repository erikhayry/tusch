// A custom style from a few words, for the composer's Custom card (REQ-602): the server writes
// it and draws its example picture with the key and models saved in Settings.
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import { comicsApi } from '#lib/features/panels/client/panel-image-request.ts';
import { GenerationFailure, toGenerationFailure } from './generation-failure';

export const GeneratedStyleSchema = Schema.Struct({
	name: Schema.String,
	description: Schema.String,
	/** Base64 WebP; none when only the description could be made (REQ-602-6). */
	picture: Schema.optionalKey(Schema.String),
});

export class GenerateStyle extends Command.Service<GenerateStyle>()('tusch/comics/GenerateStyle', {
	args: { words: Schema.String },
	success: GeneratedStyleSchema,
	error: GenerationFailure,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return ({ words }) =>
				Effect.gen(function* () {
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					return yield* api.style({
						payload: { words, ...(globalInstructions !== '' && { globalInstructions }) },
					});
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
