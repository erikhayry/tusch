// What a panel image request sends, from the comic as stored. The stage's Generate drawer and
// a quick strip, which draws its panels as soon as it is written (REQ-583), both send it.
import { Effect, Struct } from 'effect';
import { HttpClient } from 'effect/http';
import { HttpApiClient } from 'effect/http-api';
import { TuschApi } from '#lib/api/tusch-api.ts';
import type { CreatePanelImageInput } from '#lib/features/panels/contracts/create-panel-image.ts';
import type { Comic, Panel } from '#lib/types/comic.ts';

/** The comics group of the typed API client, at this page's origin. */
export const comicsApi = Effect.gen(function* () {
	const httpClient = yield* HttpClient.HttpClient;
	return yield* HttpApiClient.group(TuschApi, {
		group: 'comics',
		httpClient,
		baseUrl: location.origin,
	});
});

/** The part of a panel image request that comes from the comic and the panel. */
export const panelImagePayload = (
	comic: Comic,
	panel: Panel,
	globalInstructions: string,
): Omit<CreatePanelImageInput, 'instructions'> => ({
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
