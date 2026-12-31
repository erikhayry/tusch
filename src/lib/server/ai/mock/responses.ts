// The mock gateway's canned answers (docs/rules/testing.md, "AI is always mocked"), as v1
// gave them. The crop boxes are measured against the bundled images, so keep their sizes.
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { CharacterBoxesSchema } from '#lib/types/comic.ts';
import type { OpenAiOutput } from '../ai-gateway';
import { COMIC_DATA } from './comic-data';

export type CharacterBoxes = typeof CharacterBoxesSchema.Type;

export const CANNED_COMIC_TITLE = COMIC_DATA.data.title;

/** The id of the one character the mock adds to a comic made from an earlier one (REQ-499-6). */
const ADDED_CHARACTER_ID = '5e8c2f1a-9b3d-4e7f-a6c2-1d4b8e9f0a13';

/**
 * The create-comic response with the given title, panel count and number of the canned
 * characters. The canned panels repeat when more are asked for (ids are replaced by the
 * server anyway). A comic made from an earlier one gets the earlier characters back
 * unchanged, plus one canned character the story adds.
 */
export function createComicResponse(
	title: string,
	panelCount = COMIC_DATA.data.panels.length,
	characterCount = COMIC_DATA.data.characters.length,
	earlierCharacters: ReadonlyArray<CharacterPrompt> = [],
): OpenAiOutput {
	const { panels, characters } = COMIC_DATA.data;
	const data = {
		...COMIC_DATA.data,
		title,
		characters:
			earlierCharacters.length > 0
				? [
						...earlierCharacters,
						{ ...characters[0], id: ADDED_CHARACTER_ID, name: 'Mock newcomer' },
					]
				: characters.slice(0, characterCount),
		panels: Array.from({ length: panelCount }, (_, index) => panels[index % panels.length]),
	};
	return {
		output: [
			{
				type: 'message',
				content: [{ type: 'output_text', text: JSON.stringify({ data }) }],
			},
		],
	};
}

/** A long comic's next part (#1074): the canned panels, as many as asked for, and nobody new. */
export function morePanelsResponse(panelCount: number): OpenAiOutput {
	const { panels } = COMIC_DATA.data;
	const data = {
		characters: [],
		panels: Array.from({ length: panelCount }, (_, index) => panels[index % panels.length]),
	};
	return {
		output: [
			{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ data }) }] },
		],
	};
}

const CREATE_PANEL_TEXT =
	'{"data":{"editorialTitle":"","captions":["Ådalen, maj 1931. En arbetskonflikt hade skärpts kring strejkbryteriet.","Innan tåget gav sig av samlades människor för att protestera."],"dialogue":[{"characterId":"a3c916f0-539b-4ab5-86e3-8cc3f72b09f4","text":"Vi håller ihop och går lugnt."},{"characterId":"8d5307a9-0215-4f7e-9c93-f13407d2b960","text":"Ska jag följa med?"}],"visualDescription":"Vid en samlingsplats i Frånö gör sig människor redo att gå ut på vägen. Arbetaren håller en hoprullad tygbanderoll medan den unga åskådaren står intill med sin tygväska. Fler demonstranter ansluter i bakgrunden; stämningen är allvarlig men samlad. Vårgrönska kantar den öppna vägen.","place":"Frånö, Ångermanland","season":"spring","timeOfDay":"morning","year":1931,"id":"6b58b59b-4e28-4b8e-9e7b-e59515848e99"}}';

/**
 * The add-panel response with a fresh panel id each time: a user can add several panels to one
 * comic, and panels sharing an id would make the second insert vanish.
 */
export function createPanelResponse(): OpenAiOutput {
	const { data } = JSON.parse(CREATE_PANEL_TEXT);
	return {
		output: [
			{
				type: 'reasoning',
				content: [],
			},
			{
				type: 'message',
				content: [
					{
						type: 'output_text',
						text: JSON.stringify({ data: { ...data, id: crypto.randomUUID() } }),
					},
				],
			},
		],
	};
}

/** A text response whose data doesn't match the comic schema (REQ-185-2). */
export const INVALID_TEXT_RESPONSE: OpenAiOutput = {
	output: [
		{
			type: 'message',
			content: [{ type: 'output_text', text: JSON.stringify({ data: { title: 'Mock' } }) }],
		},
	],
};

/**
 * A custom style made from the user's words, so a scenario can see what it was made from
 * (REQ-602-1): the name is the words, the description the words and a few more.
 */
export function createStyleResponse(words: string): OpenAiOutput {
	const name = words.trim().slice(0, 40).trim();
	const description = `${words.trim()}, with bold ink outlines, flat colour fills and soft light`;
	const text = JSON.stringify({ data: { name, description: description.slice(0, 500) } });
	return { output: [{ type: 'message', content: [{ type: 'output_text', text }] }] };
}

/** The models the mock lists for any key it accepts: one text model and one image model. */
export const MOCK_MODELS = ['gpt-6-luna', 'gpt-image-2.5-flare'] as const;
export const MOCK_GOOGLE_MODELS = ['gemini-luna', 'gemini-flare-image'] as const;
