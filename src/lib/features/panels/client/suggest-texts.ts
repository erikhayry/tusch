// Other ways to say one of a panel's texts (#887): the AI reads it with the panels around it.
import { Effect, Schema } from 'effect';
import type { KeyValueStore } from 'effect/persistence';
import { Command } from 'effect/ui';
import { storyPanels } from '#lib/features/comics/client/check-story.ts';
import type { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { comicNamed } from '#lib/features/comics/client/comic-named.ts';
import {
	GenerationFailure,
	toGenerationFailure,
} from '#lib/features/comics/client/generation-failure.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import type { Comic } from '#lib/types/comic.ts';
import {
	type SuggestedText,
	SuggestedTextSchema,
	type TextSuggestionsInput,
	TextSuggestionSchema,
} from '../contracts/text-suggestions';
import { comicsApi } from './panel-image-request';

/** Which text: a caption or a line by its place in the panel; a panel has one scene. */
const PlaceSchema = Schema.Struct({ kind: SuggestedTextSchema, index: Schema.Int });

/**
 * What is sent for one text of `comic`: the text, who says it, and its panel with the ones
 * before and after. Nothing when the comic has no such text, or it is empty.
 */
export const suggestionsInput = (
	comic: Comic,
	panelId: string,
	{ kind, index }: { readonly kind: SuggestedText; readonly index: number },
): TextSuggestionsInput | null => {
	const at = comic.panels.findIndex(({ id }) => id === panelId);
	const panel = comic.panels[at];
	const line = kind === 'line' ? panel?.dialogue[index] : undefined;
	const text =
		kind === 'caption' ? panel?.captions[index] : (line?.text ?? panel?.visualDescription);
	if (panel === undefined || (kind === 'line' && line === undefined) || !text?.trim()) {
		return null;
	}
	const panels = storyPanels(comic);
	const [before, here, after] = [panels[at - 1], panels[at], panels[at + 1]];
	const speaker = comic.characters.find(({ id }) => id === line?.characterId)?.name;
	return here === undefined
		? null
		: {
				kind,
				text,
				...(speaker !== undefined && { speaker }),
				title: comic.title,
				panel: here,
				...(before && { before }),
				...(after && { after }),
				...(comic.instructions && { comicInstructions: comic.instructions }),
			};
};

/**
 * Asks the AI for other ways to say a text. No suggestions is an answer; a request that
 * can't be sent or answered fails, since the user asked for it and is told why.
 */
export class SuggestTexts extends Command.Service<SuggestTexts>()('tusch/panels/SuggestTexts', {
	args: { comicId: Schema.String, panelId: Schema.String, place: PlaceSchema },
	success: Schema.Array(TextSuggestionSchema),
	error: GenerationFailure,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | KeyValueStore.KeyValueStore>();
			const api = yield* comicsApi;
			return ({ comicId, panelId, place }) =>
				Effect.gen(function* () {
					const input = suggestionsInput(yield* comicNamed(comicId), panelId, place);
					if (input === null) {
						return [];
					}
					// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
					const globalInstructions = yield* readGlobalInstructions;
					const { suggestions } = yield* api.textSuggestions({
						payload: { ...input, ...(globalInstructions !== '' && { globalInstructions }) },
					});
					return suggestions;
				}).pipe(Effect.mapError(toGenerationFailure), Effect.provideContext(services));
		}),
	);
}
