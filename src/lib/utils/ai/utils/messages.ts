import type { CoverPrompt } from '#lib/features/comics/contracts/createCoverImage.ts';
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { CharacterReference } from '#lib/features/panels/contracts/createPanelImage.ts';
import type { CharacterBoxes } from '#lib/utils/ai/aiTypes.ts';
import {
	ComicLayoutEnum,
	ComicStyleEnum,
	type ComicLayout,
	type ComicStyle,
	type Panel,
} from '#lib/types/index.ts';
import { STYLES } from '#lib/utils/comicStyles.ts';
import type { ResponseInputItem } from 'openai/resources/responses/responses.mjs';
import { OPEN_AI_ROLE, OPEN_AI_TYPE } from './settings';

const GLOBAL_HOWS = {
	PANEL: [
		'OUTPUT LANGUAGE: The output language MUST strictly match the primary language of the source text.',
		'YEAR MATCHING: You MUST ALWAYS include the "year" field in the response. It must accurately reflect the time period/year setting of the panel (e.g. 1931). Never omit or default the year unless historically indeterminate.',
		'CHARACTER LINKING: Whenever a main character speaks or acts in dialogue, set "characterId" to their exact matching UUID from the comic\'s "characters" array. Do NOT invent new IDs or leave it null if the speaker exists in the characters list.',
	],
	COMIC: [
		'NO ART STYLE IN DESCRIPTIONS: Visual descriptions ("visualDescription") and alt text MUST NEVER include art style terminology, medium references, rendering techniques, or preset names (e.g., DO NOT write "in anime style", "cel-shaded", "comic book art", "watercolor", "inked lines"). Describe ONLY pure scene content: subject matter, actions, spatial layout, lighting conditions, character expressions, and physical props.',
		'CHARACTERS: Define 1 to 3 primary characters with detailed visual traits (facial features, hair, signature clothing) and add them to the comic\'s "characters" array.',
	],
	IMAGE: [
		'STRICT ART STYLE SEPARATION: Keep art style instructions completely separate from scene descriptions. The "visualDescription" / "alt" text is used directly for screen reader alt text and must remain 100% style-agnostic.',
		'PURE ALT TEXT / DESCRIPTION: The "alt" field and "visualDescription" MUST contain ONLY subject matter, character poses, facial expressions, camera composition, environment layout, and lighting. NEVER mention style presets, rendering engines, ink styles, or medium names in alt text.',
		'NO TEXT IN IMAGE: Do NOT include any speech bubbles, dialogue, captions, logos, or written text inside the rendered visual output.',
		'NO BORDERS: Do NOT render outer panel frames, gutter borders, or multi-panel splits. Output a clean, single-frame scene.',
	],
};

/**
 * The model reports a look the USER INSTRUCTION changed, so it is kept for later panel images
 * (REQ-412-2). Without that, the descriptions made at creation would win again.
 */
const LOOK_UPDATE_RULE =
	'LOOK UPDATE: If the USER INSTRUCTION changes a character\'s look (hair, facial hair, clothing, accessories), set that character\'s "description" to their complete updated description, keeping every trait the instruction does not change. For every other character set "description" to null.';

export const INIT = {
	WHAT: 'Create a structured comic script based on the attached URL and context.',
	HOWS: [...GLOBAL_HOWS.PANEL, ...GLOBAL_HOWS.COMIC],
};

/** Start of the panel count line; the E2E mock reads the count from it. */
export const PANEL_COUNT_PREFIX = 'PANEL COUNT: Generate exactly ';

/**
 * Used in place of the count line when the user leaves the count empty (REQ-506-1). The E2E
 * mock checks for it, so a request without it gets no panels.
 */
export const PANEL_COUNT_AUTO_RULE =
	'PANEL COUNT: Choose the number of panels yourself, from 1 to 30, so that they fit the source, the USER STORY and the instructions, and form a cohesive narrative arc.';

/** A quick strip (REQ-583): the model picks 3 or 4 short panels; the server keeps at most 4. */
export const STRIP_PANEL_COUNT_RULE =
	'PANEL COUNT: Choose 3 or 4 panels yourself, like a newspaper strip: a short story with a clear beginning and end, that fits the source, the USER STORY and the instructions.';

/**
 * The reader puts captions in a panel's top-left quarter and speech in its bottom band
 * (`PanelBoxes.svelte`); the E2E mock gives no image to a request without the rule (REQ-423-1).
 */
export const PANEL_CLEAR_AREAS_RULE =
	'KEEP TEXT AREAS CLEAR: Keep the top-left quarter and the bottom band of the image free of faces, heads and key action; show only background there, so captions and speech bubbles can sit on top.';

/** The cover's title sits top-left (REQ-423-3). */
export const COVER_CLEAR_AREA_RULE =
	'KEEP TITLE AREA CLEAR: Keep the top-left corner of the image free of faces, heads and key action; show only background there, so the title can sit on top.';

export const COVER_IMAGE = {
	WHAT: 'Generate a cover image for the comic based on the attached comic characters, panels, and style.',
	HOWS: [...GLOBAL_HOWS.IMAGE, COVER_CLEAR_AREA_RULE],
};

export const IMAGE = {
	WHAT: 'Generate a detailed visual prompt and metadata for rendering a single comic panel image.',
	HOWS: [...GLOBAL_HOWS.IMAGE, PANEL_CLEAR_AREAS_RULE],
};

export const PANEL = {
	WHAT: 'Insert a new comic panel script into an existing comic sequence.',
	HOWS: [
		'INDEX INSERTION: The panel must be inserted at the exact 0-based array index provided. Subsequent panels will shift right.',
		'CONTINUITY: Cross-reference surrounding panels (previous and next) to maintain logical visual continuity, tone, and character positioning.',
		...GLOBAL_HOWS.PANEL,
	],
};

/** Standing user instructions; added after the built-in rules, nothing when empty. */
function buildGlobalInstructions(globalInstructions: string): string[] {
	return globalInstructions ? [`USER GLOBAL INSTRUCTIONS: ${globalInstructions}`] : [];
}

/** The comic's own instructions, after the global ones and before any per-request one (REQ-372-3). */
function buildComicInstructions(comicInstructions: string): string[] {
	return comicInstructions ? [`COMIC INSTRUCTIONS: ${comicInstructions}`] : [];
}

/** The new panel's own instruction from the popup, last; nothing when left empty (REQ-445-3). */
function buildPanelInstruction(instruction: string): string[] {
	return instruction.trim() ? [`USER INSTRUCTION: ${instruction}`] : [];
}

/**
 * A preset's rules, or the user's own description (REQ-97-3). The description replaces the
 * preset rules, so the model isn't given two styles to choose between.
 */
function buildStyleInstruction(styleKey: ComicStyle, customStyle: string | undefined): string[] {
	if (styleKey === ComicStyleEnum.enum.custom) {
		return [
			`MANDATORY CUSTOM STYLE: "${customStyle ?? ''}"`,
			'ENFORCEMENT: Apply this custom style strictly to the downstream image generator prompt string. DO NOT insert the style description or its keywords into "visualDescription" or "alt" fields.',
		];
	}

	const styleDef = STYLES[styleKey];
	if (!styleDef) {
		return [`STYLE PRESET: ${styleKey}`];
	}

	return [
		`MANDATORY MASTER PROMPT PREFIX: "${styleDef.masterStylePrompt}"`,
		`LINEWORK RULE: ${styleDef.linework}`,
		`COLORING RULE: ${styleDef.coloringStyle}`,
		`SHADING & LIGHTING RULE: ${styleDef.shadingAndLighting}`,
		`ALLOWED PALETTE: ${styleDef.palette.join(', ')}`,
		'ENFORCEMENT: Apply these style rules strictly to the downstream image generator prompt string. DO NOT insert any of these style rules or keywords into "visualDescription" or "alt" fields.',
		`STRICT STYLE LOCK PRESET: ${JSON.stringify(STYLES[styleKey])}`,
	];
}

/** The user's few words for a custom style, as the description request sends them (REQ-602-1). */
export const STYLE_WORDS_PREFIX = 'STYLE WORDS: ';

export const STYLE_DESCRIPTION = {
	WHAT: 'WHAT: Write a description of a comic art style from the few words given in STYLE WORDS.',
	HOWS: [
		'RULES: Write one to three sentences that keep the meaning of the words and describe the drawing: line, colour, light, texture and mood. Keep it under 500 characters. Return it as "description".',
		'RULES: Give the style a short name of two or three words, under 40 characters, that keeps the words. Return it as "name".',
	],
};

/** The example picture of a custom style: no text, so it needs no clear areas (REQ-602-1). */
export const STYLE_IMAGE = {
	WHAT: 'WHAT: Draw one example picture of a comic scene in the MANDATORY CUSTOM STYLE below. No text, letters or speech bubbles.',
};

export function buildStyleDescriptionMessages(words: string): string[] {
	return [STYLE_DESCRIPTION.WHAT, `${STYLE_WORDS_PREFIX}${words}`, ...STYLE_DESCRIPTION.HOWS];
}

export function buildStyleImageMessages(description: string): string[] {
	return [STYLE_IMAGE.WHAT, ...buildStyleInstruction('custom', description)];
}

/** Start of the earlier comic's characters line; the E2E mock reads them back from it (REQ-499-6). */
export const EARLIER_CHARACTERS_PREFIX = 'CHARACTERS FROM THE EARLIER COMIC: ';
/** Start of the earlier comic's panels line, sent only when the story continues (REQ-499-4). */
export const EARLIER_PANELS_PREFIX = 'PANELS OF THE EARLIER COMIC, CONTINUE AFTER THE LAST ONE: ';

/** The characters a new comic keeps as they are; the model may only add new ones (REQ-499-6). */
function buildEarlierCharacters(characters: CharacterPrompt[] | undefined): string[] {
	if (!characters?.length) {
		return [];
	}

	return [
		`${EARLIER_CHARACTERS_PREFIX}${JSON.stringify(characters)}`,
		'KEEP CHARACTERS: Every character in CHARACTERS FROM THE EARLIER COMIC appears in "characters" unchanged: the same id, name and description. Add a new character only when the story needs one.',
	];
}

/** The panels the new comic picks up after; the story continues from the last of them. */
function buildEarlierPanels(panels: PanelPrompt[] | undefined): string[] {
	if (panels === undefined) {
		return [];
	}

	return [
		`${EARLIER_PANELS_PREFIX}${JSON.stringify(panels)}`,
		'CONTINUATION: The new panels follow on from the last panel of the earlier comic, with the same places, tone and story so far. Do not repeat its panels.',
	];
}

/** The panel-count line of an initial prompt: a quick strip's rule, the user's count, or the AI's choice. */
function panelCountRule(panelCount: number | undefined, layout: ComicLayout | undefined): string[] {
	if (layout === ComicLayoutEnum.enum.strip) {
		return [STRIP_PANEL_COUNT_RULE];
	}
	return [
		panelCount === undefined
			? PANEL_COUNT_AUTO_RULE
			: `${PANEL_COUNT_PREFIX}${panelCount} sequential panels that form a cohesive narrative arc.`,
	];
}

export function buildInitialMessages(
	{
		url,
		story,
		panelCount,
		layout,
		previousCharacters,
		previousPanels,
	}: {
		url?: string;
		story?: string;
		/** Undefined when the user left the count empty: the AI picks it (`PANEL_COUNT_AUTO_RULE`). */
		panelCount?: number;
		/** A quick strip picks its own count (`STRIP_PANEL_COUNT_RULE`) whatever `panelCount` says. */
		layout?: ComicLayout;
		previousCharacters?: CharacterPrompt[];
		previousPanels?: PanelPrompt[];
	},
	style: ComicStyle,
	customStyle: string | undefined,
	globalInstructions = '',
	comicInstructions = '',
): string[] {
	return [
		INIT.WHAT,
		...(url ? [`Source URL: ${url}`] : []),
		...(story ? [`USER STORY: ${story}`] : []),
		...buildEarlierCharacters(previousCharacters),
		...buildEarlierPanels(previousPanels),
		...INIT.HOWS,
		...panelCountRule(panelCount, layout),
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
	];
}

export function buildCoverImageMessages({
	comic,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
}: {
	comic: CoverPrompt;
	customStyle?: string;
	globalInstructions?: string;
	comicInstructions?: string;
}): string[] {
	return [
		COVER_IMAGE.WHAT,
		...COVER_IMAGE.HOWS,
		...buildStyleInstruction(comic.style, customStyle),
		`CHARACTERS: ${JSON.stringify(comic.characters)}`,
		`PANELS: ${JSON.stringify(comic.panels)}`,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
	];
}

export function buildPanelImageMessages({
	panel,
	instructions,
	characters,
	characterReferences = [],
	style,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
}: {
	panel: Pick<
		Panel,
		'visualDescription' | 'dialogue' | 'captions' | 'place' | 'year' | 'season' | 'timeOfDay'
	>;
	instructions: string;
	characters: CharacterPrompt[];
	characterReferences?: Pick<CharacterReference, 'characterId' | 'characterName'>[];
	style: ComicStyle;
	customStyle?: string;
	globalInstructions?: string;
	comicInstructions?: string;
}): string[] {
	const meta: string[] = [];

	if (panel.visualDescription) {
		meta.push(`Visual Description: ${panel.visualDescription}`);
	}
	if (panel.dialogue?.length) {
		const dialogText = panel.dialogue.map(({ text }) => text).join('. ');
		meta.push(`Dialogue context for emotion/acting: ${dialogText}`);
	}
	if (panel.captions?.length) {
		meta.push(`Scene mood/context: ${panel.captions.join('. ')}`);
	}
	if (panel.place) {
		meta.push(`Location: ${panel.place}`);
	}
	if (panel.year) {
		meta.push(`Year/Era setting: ${panel.year}`);
	}
	if (panel.season) {
		meta.push(`Season: ${panel.season}`);
	}
	if (panel.timeOfDay) {
		meta.push(`Time of day: ${panel.timeOfDay}`);
	}

	meta.push(`Characters in comic: ${JSON.stringify(characters)}`);
	// Each reference image is one attached in the same order; the name says whose look it shows.
	for (const { characterId, characterName } of characterReferences) {
		meta.push(
			`CHARACTER REFERENCE: The attached full-body image of "${characterName}" (id ${characterId}) shows that character. Take their hair and clothes from the reference, not from the description.`,
		);
	}

	return [
		IMAGE.WHAT,
		...meta,
		...IMAGE.HOWS,
		LOOK_UPDATE_RULE,
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		`USER INSTRUCTION: ${instructions}`,
	];
}

/** Prefix of the hint line; the mock gateway reads the boxes back from it. */
export const CURRENT_BOXES_PREFIX = 'Current boxes, may be wrong: ';

export const FIX_CROP = {
	WHAT: 'Find one character in the attached comic panel image and return the pixel boxes of the head and of the full body.',
	HOWS: [
		'COORDINATES: Boxes are pixels of the attached image, origin at the top left. Every box MUST lie inside the image: x and y at least 0, x + width at most the image width, y + height at most the image height.',
		'HEAD: The head box covers the whole head, including hair.',
		'FULL BODY: The full box covers the whole body, from the top of the head to the feet.',
		'IDENTITY: Use the character description to tell the character apart from the others in the image.',
	],
};

export function buildFixCharacterCropMessages({
	character,
	width,
	height,
	current,
}: {
	character: CharacterPrompt;
	width: number;
	height: number;
	current?: CharacterBoxes;
}): string[] {
	return [
		FIX_CROP.WHAT,
		`Image size: ${width}x${height}`,
		`Character: ${JSON.stringify(character)}`,
		...(current ? [`${CURRENT_BOXES_PREFIX}${JSON.stringify(current)}`] : []),
		...FIX_CROP.HOWS,
	];
}

export function buildPanelMessages(
	index: number,
	panels: PanelPrompt[],
	globalInstructions = '',
	comicInstructions = '',
	instruction = '',
): string[] {
	return [
		PANEL.WHAT,
		`Target insertion index: ${index}`,
		`Existing Panels Context: ${JSON.stringify(panels)}`,
		...PANEL.HOWS,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		...buildPanelInstruction(instruction),
	];
}

export function getChatMessages(messages: string[]): ResponseInputItem[] {
	return messages.map((message) => ({
		role: OPEN_AI_ROLE.SYSTEM,
		content: message,
	}));
}

export function getImageMessages(imageUrls: string[]): ResponseInputItem[] {
	if (imageUrls.length === 0) {
		return [];
	}

	return [
		{
			role: OPEN_AI_ROLE.USER,
			content: [
				{
					type: OPEN_AI_TYPE.TEXT,
					text: 'Use attached images as reference to user instruction',
				},
				...imageUrls.map((imageUrl) => ({
					type: OPEN_AI_TYPE.IMAGE,
					image_url: imageUrl,
					detail: 'auto' as const,
				})),
			],
		},
	];
}
