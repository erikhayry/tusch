// The mock gateway's images. The crop boxes are measured against the bundled images, so keep their
// sizes.
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { OpenAiOutput } from '../ai-gateway';
import { MOCK_COVER_IMAGE_BASE64 } from './cover-image';
import { MOCK_LANDSCAPE_IMAGE_BASE64 } from './landscape-image';
import { MOCK_PANEL_IMAGE_BASE64 } from './panel-image';
import type { CharacterBoxes } from './responses';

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
