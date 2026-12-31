// The rules and instructions several prompts share. The mock gateway reads some lines back (the
// clear-area rules), so a change to a marked constant changes what E2E proves.
import type { ComicStyle, Panel } from '#lib/types/comic.ts';
import { STYLES } from './comic-styles';

/** What a panel shows, never how it is drawn; its images take the style from their own prompt. */
export const NO_ART_STYLE_RULE =
	'NO ART STYLE IN DESCRIPTIONS: Visual descriptions ("visualDescription") and alt text MUST NEVER include art style terminology, medium references, rendering techniques, or preset names (e.g., DO NOT write "in anime style", "cel-shaded", "comic book art", "watercolor", "inked lines"). Describe ONLY pure scene content: subject matter, actions, spatial layout, lighting conditions, character expressions, and physical props.';

export const GLOBAL_HOWS = {
	PANEL: [
		'OUTPUT LANGUAGE: The output language MUST strictly match the primary language of the source text.',
		'YEAR MATCHING: You MUST ALWAYS include the "year" field in the response. It must accurately reflect the time period/year setting of the panel (e.g. 1931). Never omit or default the year unless historically indeterminate.',
		'CHARACTER LINKING: Whenever a main character speaks or acts in dialogue, set "characterId" to their exact matching UUID from the comic\'s "characters" array. Do NOT invent new IDs or leave it null if the speaker exists in the characters list.',
	],
	COMIC: [
		NO_ART_STYLE_RULE,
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
export const LOOK_UPDATE_RULE =
	'LOOK UPDATE: If the USER INSTRUCTION changes a character\'s look (hair, facial hair, clothing, accessories), set that character\'s "description" to their complete updated description, keeping every trait the instruction does not change. For every other character set "description" to null.';

/** Start of the source line; the E2E mock reads the link from it (REQ-762-1). */
export const SOURCE_URL_PREFIX = 'Source URL: ';

/**
 * The reader puts captions in a panel's top-left quarter and speech in its bottom band
 * (`PanelBoxes.svelte`); the E2E mock gives no image to a request without the rule (REQ-423-1).
 */
export const PANEL_CLEAR_AREAS_RULE =
	'KEEP TEXT AREAS CLEAR: Keep the top-left quarter and the bottom band of the image free of faces, heads and key action; show only background there, so captions and speech bubbles can sit on top.';

/**
 * Every image of a kids comic gets this, on top of OpenAI's moderation (docs/v2/ux-proposal.md,
 * "Decisions for kids mode"). The E2E mock gives no image to a kids request without it.
 */
export const KIDS_SAFE_RULE =
	"KID SAFE: This picture is for a children's comic that a child wrote. Draw it so it suits young children: friendly and gentle, with no blood, gore, weapons used to hurt, frightening monsters, nudity or anything scary or cruel. If the words ask for something unsuitable, draw a gentle, harmless version of the scene instead.";

/** The cover's title sits top-left (REQ-423-3). */
export const COVER_CLEAR_AREA_RULE =
	'KEEP TITLE AREA CLEAR: Keep the top-left corner of the image free of faces, heads and key action; show only background there, so the title can sit on top.';

/** Standing user instructions; added after the built-in rules, nothing when empty. */
export function buildGlobalInstructions(globalInstructions: string): string[] {
	return globalInstructions ? [`USER GLOBAL INSTRUCTIONS: ${globalInstructions}`] : [];
}

/** The comic's own instructions, after the global ones and before any per-request one (REQ-372-3). */
export function buildComicInstructions(comicInstructions: string): string[] {
	return comicInstructions ? [`COMIC INSTRUCTIONS: ${comicInstructions}`] : [];
}

/** The new panel's own instruction from the popup, last; nothing when left empty (REQ-445-3). */
export function buildPanelInstruction(instruction: string): string[] {
	return instruction.trim() ? [`USER INSTRUCTION: ${instruction}`] : [];
}

/**
 * A preset's rules, or the user's own description (REQ-97-3). The description replaces the
 * preset rules, so the model isn't given two styles to choose between.
 */
export function buildStyleInstruction(
	styleKey: ComicStyle,
	customStyle: string | undefined,
): string[] {
	if (styleKey === 'custom') {
		return [
			`MANDATORY CUSTOM STYLE: "${customStyle ?? ''}"`,
			'ENFORCEMENT: Apply this custom style strictly to the downstream image generator prompt string. DO NOT insert the style description or its keywords into "visualDescription" or "alt" fields.',
		];
	}

	const styleDef = STYLES[styleKey];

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

export type PanelMeta = Pick<
	Panel,
	'visualDescription' | 'dialogue' | 'captions' | 'place' | 'year' | 'season' | 'timeOfDay'
>;

/** What a panel shows and where and when it is set, one line each; a missing part has no line. */
export function panelMeta(panel: PanelMeta): string[] {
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
	return meta;
}
