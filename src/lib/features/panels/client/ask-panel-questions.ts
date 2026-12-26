// The questions before a drawing (#880): the AI reads the brief as the image request will
// have it, and asks only about what is unclear.
import { Effect, Schema, Struct } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import {
	type PanelQuestionsResult,
	PanelQuestionsResultSchema,
} from '../contracts/panel-questions';
import { asDataUrl, comicsApi, currentImage, panelPrompt } from './panel-image-request';
import { findComic } from './workflows/save-cover-image';

const NOTHING_TO_ASK: PanelQuestionsResult = { plan: '', questions: [] };

/**
 * Asks the AI what it would ask. It never fails: a request that can't be sent or answered is
 * nothing to ask, and the empty plan says the brief could not be read (#980).
 */
export class AskPanelQuestions extends Command.Service<AskPanelQuestions>()(
	'tusch/panels/AskPanelQuestions',
	{
		args: {
			comicId: Schema.String,
			panelId: Schema.String,
			instructions: Schema.String,
			/** "Redraw current": the image the drawing starts from is read too. */
			useCurrentImage: Schema.Boolean,
			/** The characters whose look is attached. */
			references: Schema.Array(Schema.String),
			/** Before a landscape is drawn from the approved portrait: only its framing (#882). */
			framing: Schema.optionalKey(Schema.Boolean),
		},
		success: PanelQuestionsResultSchema,
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<
				AssetStore | ComicRepository | KeyValueStore.KeyValueStore
			>();
			const api = yield* comicsApi;
			return ({ comicId, panelId, instructions, useCurrentImage, references, framing }) =>
				Effect.gen(function* () {
					const comic = yield* findComic(comicId);
					const index = comic.panels.findIndex(({ id }) => id === panelId);
					const panel = comic.panels[index];
					if (!panel) {
						return NOTHING_TO_ASK;
					}
					const before = comic.panels[index - 1];
					const after = comic.panels[index + 1];
					const globalInstructions = yield* readGlobalInstructions;
					const current =
						useCurrentImage && !framing ? yield* currentImage(panel.image) : undefined;
					const image = framing ? yield* asDataUrl(panel.image?.portrait) : current;
					// No portrait to look at: nothing to ask about its landscape.
					if (framing && !image) {
						return NOTHING_TO_ASK;
					}
					return yield* api.panelQuestions({
						payload: {
							panel: panelPrompt(panel),
							...(before && { before: panelPrompt(before) }),
							...(after && { after: panelPrompt(after) }),
							characters: comic.characters.map((character) => Struct.omit(character, ['images'])),
							attached: comic.characters
								.filter(({ id }) => references.includes(id))
								.map(({ name }) => name),
							instructions,
							...(globalInstructions !== '' && { globalInstructions }),
							...(comic.instructions && { comicInstructions: comic.instructions }),
							...(image && { image }),
							...(framing && { framing: true as const }),
						},
					});
				}).pipe(
					Effect.orElseSucceed(() => NOTHING_TO_ASK),
					Effect.provideContext(services),
				);
		}),
	);
}
