import { Effect } from 'effect';
import type { CreateComicInput } from '#lib/features/comics/contracts/create-comic.ts';
import { readGlobalInstructions } from '#lib/features/settings/client/preferences.ts';
import { comicNamed } from './comic-named';
import { episodeCharacters, episodePanels } from './series';

/**
 * What a comic's request sends: the form's input, the global instructions, and for a new
 * episode the earlier comic's characters. The questions before it is written get the same
 * (#884).
 */
export const comicRequest = Effect.fn('comicRequest')(function* (
	input: CreateComicInput,
	episodeOf: string | undefined,
) {
	// Read at the moment of sending, so a change in Settings counts at once (REQ-051).
	const globalInstructions = yield* readGlobalInstructions;
	const earlier = episodeOf === undefined ? undefined : yield* comicNamed(episodeOf);
	const payload: CreateComicInput = {
		...input,
		...(globalInstructions !== '' && { globalInstructions }),
		...(earlier && {
			previousCharacters: episodeCharacters(earlier),
			// Only a continued story follows on from the earlier panels (REQ-499-5).
			...(input.storyKind === 'continue' && { previousPanels: episodePanels(earlier) }),
		}),
	};
	return { payload, earlier, globalInstructions };
});
