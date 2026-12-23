// The mock gateway's canned answers (docs/rules/testing.md, "AI is always mocked"), as v1
// gave them. The crop boxes are measured against the bundled images, so keep their sizes.
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { CharacterBoxesSchema } from '#lib/types/comic.ts';
import type { OpenAiOutput } from '../ai-gateway';
import { COMIC_DATA } from './comic-data';
import { MOCK_COVER_IMAGE_BASE64 } from './cover-image';
import { MOCK_LANDSCAPE_IMAGE_BASE64 } from './landscape-image';
import { MOCK_PANEL_IMAGE_BASE64 } from './panel-image';

type CharacterBoxes = typeof CharacterBoxesSchema.Type;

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

const IMAGE_RESPONSE_DATA = {
	data: {
		alt: 'mock alt text',
		width: 1024,
		height: 1536,
		characters: [
			{
				id: 'a3c916f0-539b-4ab5-86e3-8cc3f72b09f4',
				panelId: 'ad01f7ac-b88b-41dd-a94a-37bb307278fa',
				description: null,
				head: {
					x: 187,
					y: 83,
					width: 179,
					height: 202,
				},
				full: {
					x: 0,
					y: 72,
					width: 410,
					height: 1464,
				},
			},
			{
				id: '8d5307a9-0215-4f7e-9c93-f13407d2b960',
				panelId: 'ad01f7ac-b88b-41dd-a94a-37bb307278fa',
				description: null,
				head: {
					x: 387,
					y: 281,
					width: 165,
					height: 173,
				},
				full: {
					x: 350,
					y: 272,
					width: 290,
					height: 1118,
				},
			},
			{
				id: '0a928c58-c171-438a-9783-16b174be9ff2',
				panelId: 'ad01f7ac-b88b-41dd-a94a-37bb307278fa',
				description: null,
				head: {
					x: 832,
					y: 421,
					width: 101,
					height: 111,
				},
				full: {
					x: 755,
					y: 421,
					width: 210,
					height: 681,
				},
			},
		],
	},
};

export const CREATE_COVER_IMAGE_RESPONSE: OpenAiOutput = {
	output: [
		{
			type: 'reasoning',
			content: [],
		},
		{
			type: 'image_generation_call',
			result: MOCK_COVER_IMAGE_BASE64,
		},
		{
			type: 'reasoning',
			content: [],
		},
		{
			type: 'message',
			content: [
				{
					type: 'output_text',
					text: JSON.stringify(IMAGE_RESPONSE_DATA),
				},
			],
		},
	],
};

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

/** The image data the mock answers with; boxes are in the pixels of its own image. */
type CannedImage = {
	alt: string;
	width: number;
	height: number;
	characters: ReadonlyArray<CharacterBoxes>;
};

const LANDSCAPE_IMAGE_DATA: CannedImage = {
	alt: 'mock alt text',
	width: 1536,
	height: 1024,
	characters: [
		{
			head: { x: 120, y: 120, width: 200, height: 220 },
			full: { x: 60, y: 90, width: 420, height: 900 },
		},
		{
			head: { x: 980, y: 200, width: 210, height: 240 },
			full: { x: 900, y: 180, width: 330, height: 820 },
		},
	],
};

const PANEL_IMAGE_DATA = {
	data: {
		alt: 'mock alt text',
		width: 1024,
		height: 1536,
		characters: [
			{
				id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
				panelId: 'ad01f7ac-b88b-41dd-a94a-37bb307278fa',
				description: null,
				head: {
					x: 190,
					y: 220,
					width: 170,
					height: 200,
				},
				full: {
					x: 32,
					y: 220,
					width: 445,
					height: 1290,
				},
			},
			{
				id: 'aaaaaaaa-0000-4000-8000-0000000000c2',
				panelId: 'ad01f7ac-b88b-41dd-a94a-37bb307278fa',
				description: null,
				head: {
					x: 810,
					y: 390,
					width: 190,
					height: 220,
				},
				full: {
					x: 740,
					y: 390,
					width: 284,
					height: 1020,
				},
			},
		],
	},
};

export const CREATE_PANEL_IMAGE_RESPONSE: OpenAiOutput = {
	output: [
		{
			type: 'reasoning',
			content: [],
		},
		{
			type: 'image_generation_call',
			result: MOCK_PANEL_IMAGE_BASE64,
		},
		{
			type: 'reasoning',
			content: [],
		},
		{
			type: 'message',
			content: [
				{
					type: 'output_text',
					text: JSON.stringify(PANEL_IMAGE_DATA),
				},
			],
		},
	],
};

/**
 * A character the canned image crops, with the description the image gives it: `null` when the
 * look is unchanged, the changed description when the request's instruction changed it (REQ-412-2).
 */
export type CannedCharacter = {
	id: string;
	description: CharacterPrompt['description'] | null;
};

/**
 * The panel image with crop positions for the given characters. A comic made
 * through the UI has its own character ids, so the canned ids alone would
 * produce no crops for it. The two canned positions are reused in turn.
 */
export function createPanelImageResponse(characters: ReadonlyArray<CannedCharacter>): OpenAiOutput {
	return cannedImageResponse(MOCK_PANEL_IMAGE_BASE64, PANEL_IMAGE_DATA.data, characters);
}

/** The landscape variant (REQ-103-2): the same canned characters, boxes inside 1536×1024. */
export function createLandscapeImageResponse(
	characters: ReadonlyArray<CannedCharacter>,
): OpenAiOutput {
	return cannedImageResponse(MOCK_LANDSCAPE_IMAGE_BASE64, LANDSCAPE_IMAGE_DATA, characters);
}

function cannedImageResponse(
	base64: string,
	image: CannedImage,
	characters: ReadonlyArray<CannedCharacter>,
): OpenAiOutput {
	const positions = image.characters;
	const data = {
		data: {
			...image,
			characters: characters.map(({ id, description }, index) => ({
				...positions[index % positions.length],
				id,
				description,
			})),
		},
	};

	return {
		output: CREATE_PANEL_IMAGE_RESPONSE.output.map((item) => {
			if (item.type === 'image_generation_call') {
				return { ...item, result: base64 };
			}
			return item.type === 'message'
				? { ...item, content: [{ type: 'output_text' as const, text: JSON.stringify(data) }] }
				: item;
		}),
	};
}

/** An image request answered without the image tool's result (REQ-185-1). */
export const IMAGE_WITHOUT_IMAGE_RESPONSE: OpenAiOutput = {
	output: [
		{
			type: 'message',
			content: [{ type: 'output_text', text: JSON.stringify(IMAGE_RESPONSE_DATA) }],
		},
	],
};

/** A text response whose data doesn't match the comic schema (REQ-185-2). */
export const INVALID_TEXT_RESPONSE: OpenAiOutput = {
	output: [
		{
			type: 'message',
			content: [{ type: 'output_text', text: JSON.stringify({ data: { title: 'Mock' } }) }],
		},
	],
};

/** The models the mock lists for any key it accepts: one text model and one image model. */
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

const textResponse = (data: unknown): OpenAiOutput => ({
	output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ data }) }] }],
});

/** What the questions before a drawing answer when asked to ask (#880). */
export const MOCK_PANEL_QUESTIONS = {
	plan: 'The scene as it is written, seen from close up.',
	questions: [
		{
			question: 'What time of day is it?',
			answers: [
				{ text: 'As in the scene', scene: null },
				{ text: 'Early morning', scene: 'It is early morning, with low light.' },
			],
		},
		{
			question: 'How close is the camera?',
			answers: [
				{ text: 'Close up', scene: null },
				{ text: 'Half figure', scene: null },
				{ text: 'Wide shot', scene: null },
			],
		},
	],
};
export const PANEL_QUESTIONS_RESPONSE = textResponse(MOCK_PANEL_QUESTIONS);

/** What is asked before a landscape is drawn from its portrait, when asked to (#882). */
export const MOCK_FRAMING_QUESTION = {
	question: 'The wider frame has room on both sides. What goes there?',
	answers: [
		{ text: 'More of the place', scene: null },
		{ text: 'Keep it close', scene: null },
	],
};
export const FRAMING_QUESTION_RESPONSE = textResponse({
	plan: 'The same moment, with more of the place on both sides.',
	questions: [MOCK_FRAMING_QUESTION],
});

/** What the questions before a comic is written answer when asked to ask (#884). */
export const MOCK_STORY_QUESTIONS = {
	found: 'A strike in 1931 that ended in shots.',
	questions: [
		{ question: 'Whose story is it?', answers: ['The marchers', 'A soldier', 'A reporter'] },
		{ question: 'How does it end?', answers: ['With the shots', 'With what came after'] },
	],
};
export const STORY_QUESTIONS_RESPONSE = textResponse(MOCK_STORY_QUESTIONS);
/** The story is plain: the comic is written at once. */
export const NO_STORY_QUESTIONS_RESPONSE = textResponse({
	found: 'A story with one way to tell it.',
	questions: [],
});

/** The outline the mock proposes when asked for one (#885); the 3 becomes 4 panels. */
export const MOCK_OUTLINE = {
	pages: [
		{ line: 'The marchers set out for Lunde.', panels: 2 },
		{ line: 'Soldiers wait by the road.', panels: 1 },
		{ line: 'The shots, and the silence after.', panels: 3 },
	],
};
export const OUTLINE_RESPONSE = textResponse(MOCK_OUTLINE);
/**
 * What the mock reports of a written comic when asked to (#886): a caption for panel 1, a
 * scene for panel 2 and a line for panel 3. `mock-story-check-one` reports only the first.
 */
export const MOCK_STORY_CHECK = {
	checks: [
		{
			problem: 'Panel 1 never says where we are.',
			why: 'A reader may not know it is Lunde in 1931.',
			fix: 'Add a caption',
			panel: 1,
			captions: ['Lunde, 1931.'],
			dialogue: null,
			scene: null,
		},
		{
			problem: 'Panels 2 and 3 show the same moment.',
			why: 'Both are the marchers on the road.',
			fix: 'Change panel 2',
			panel: 2,
			captions: null,
			dialogue: null,
			scene: 'Soldiers wait by the road, rifles at rest.',
		},
		{
			problem: 'Panel 3 jumps ahead in time.',
			why: 'Nothing says a day has passed.',
			fix: 'Say when it is',
			panel: 3,
			captions: ['The next morning.'],
			dialogue: null,
			scene: null,
		},
	],
};
export const STORY_CHECK_RESPONSE = textResponse(MOCK_STORY_CHECK);
export const ONE_STORY_CHECK_RESPONSE = textResponse({
	checks: MOCK_STORY_CHECK.checks.slice(0, 1),
});
export const NO_STORY_CHECK_RESPONSE = textResponse({ checks: [] });
/**
 * The other ways to say a text that the mock gives (#887), whatever the text is.
 * `mock-no-suggestions` in the text gives none.
 */
export const MOCK_TEXT_SUGGESTIONS = {
	suggestions: [
		{ text: 'Lunde, 1931.', note: 'Shorter' },
		{ text: 'Lunde in 1931: the workers have had enough.', note: 'Says why' },
		{ text: 'A cold spring morning in Lunde.', note: 'Sets the mood' },
	],
};
export const TEXT_SUGGESTIONS_RESPONSE = textResponse(MOCK_TEXT_SUGGESTIONS);
export const NO_TEXT_SUGGESTIONS_RESPONSE = textResponse({ suggestions: [] });
/** No outline: the comic is written at once. */
export const NO_OUTLINE_RESPONSE = textResponse({ pages: [] });

/** Nothing is unclear: the drawing starts at once. */
export const NO_QUESTIONS_RESPONSE = textResponse({
	plan: 'The scene as it is written.',
	questions: [],
});

/** What the check after a drawing reports when asked to (#881): all right, or one thing off. */
const MOCK_MATCHES = [
	{ text: 'The scene is as it is written', ok: true, fix: null },
	{ text: 'Everyone in the scene is there', ok: true, fix: null },
];
export const MOCK_MISS = {
	text: 'The coat came out orange. The look says yellow.',
	ok: false,
	fix: 'Make the coat yellow, as the look says.',
};
export const REVIEW_RIGHT_RESPONSE = textResponse({
	checks: [...MOCK_MATCHES, { text: 'The colours follow the looks', ok: true, fix: null }],
});
export const REVIEW_MISS_RESPONSE = textResponse({ checks: [...MOCK_MATCHES, MOCK_MISS] });

/** Nothing to report: no card shows. */
export const NO_REVIEW_RESPONSE = textResponse({ checks: [] });

export const MOCK_MODELS = ['gpt-6-luna', 'gpt-image-2.5-flare'] as const;
export const MOCK_GOOGLE_MODELS = ['gemini-luna', 'gemini-flare-image'] as const;
