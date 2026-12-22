// The prompts, as v1 wrote them: each instruction is one message. The mock gateway reads
// some lines back (the panel count, the clear-area rules, the earlier characters), so a
// change to a marked constant changes what E2E proves.
import type { CoverPrompt } from '#lib/features/comics/contracts/create-cover-image.ts';
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { StoryCheckInput } from '#lib/features/comics/contracts/story-check.ts';
import type { TextSuggestionsInput } from '#lib/features/panels/contracts/text-suggestions.ts';
import type { StoryOutline } from '#lib/features/comics/contracts/story-outline.ts';
import type { StoryAnswers } from '#lib/features/comics/contracts/story-questions.ts';
import type { CharacterBoxes, ComicStyle, Panel } from '#lib/types/comic.ts';
import { STYLES } from './comic-styles';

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
export const LOOK_UPDATE_RULE =
	'LOOK UPDATE: If the USER INSTRUCTION changes a character\'s look (hair, facial hair, clothing, accessories), set that character\'s "description" to their complete updated description, keeping every trait the instruction does not change. For every other character set "description" to null.';

/** Start of the source line; the E2E mock reads the link from it (REQ-762-1). */
export const SOURCE_URL_PREFIX = 'Source URL: ';

/** Start of the line with what the user answered about the story (#884); the mock reads it. */
/** Start of the line with the outline a comic is written from (#885). */
export const OUTLINE_PREFIX =
	"OUTLINE, FOLLOW IT PAGE BY PAGE, WITH EACH PAGE'S NUMBER OF PANELS: ";

export const STORY_ANSWERS_PREFIX = 'THE USER DECIDED THIS ABOUT THE STORY, FOLLOW IT: ';

const INIT = {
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

/**
 * Every image of a kids comic gets this, on top of OpenAI's moderation (docs/v2/ux-proposal.md,
 * "Decisions for kids mode"). The E2E mock gives no image to a kids request without it.
 */
export const KIDS_SAFE_RULE =
	"KID SAFE: This picture is for a children's comic that a child wrote. Draw it so it suits young children: friendly and gentle, with no blood, gore, weapons used to hurt, frightening monsters, nudity or anything scary or cruel. If the words ask for something unsuitable, draw a gentle, harmless version of the scene instead.";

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

const PANEL = {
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

/** The user's few words for a custom style; the E2E mock builds its answer from them (REQ-602-1). */
export const STYLE_WORDS_PREFIX = 'STYLE WORDS: ';

const STYLE_DESCRIPTION = {
	WHAT: 'WHAT: Write a comic art style from the few words given in STYLE WORDS.',
	HOWS: [
		'RULES: Write one to three sentences that keep the meaning of the words and describe the drawing: line, colour, light, texture and mood. Keep it under 500 characters. Return it as "description".',
		'NAME: Give the style a short name of at most 4 words, under 40 characters. Return it as "name".',
	],
};

/** The example picture of a custom style: no text, so it needs no clear areas (REQ-602-1). */
export const STYLE_IMAGE_WHAT =
	'WHAT: Draw one example picture of a comic scene in the MANDATORY CUSTOM STYLE below. No text, letters or speech bubbles.';

export function buildStyleDescriptionMessages(words: string): string[] {
	return [STYLE_DESCRIPTION.WHAT, `${STYLE_WORDS_PREFIX}${words}`, ...STYLE_DESCRIPTION.HOWS];
}

export function buildStyleImageMessages(
	description: string,
	globalInstructions: string | undefined,
): string[] {
	return [
		STYLE_IMAGE_WHAT,
		...buildStyleInstruction('custom', description),
		...buildGlobalInstructions(globalInstructions ?? ''),
	];
}

/** Start of the earlier comic's characters line; the E2E mock reads them back from it (REQ-499-6). */
export const EARLIER_CHARACTERS_PREFIX = 'CHARACTERS FROM THE EARLIER COMIC: ';
/** Start of the earlier comic's panels line, sent only when the story continues (REQ-499-4). */
export const EARLIER_PANELS_PREFIX = 'PANELS OF THE EARLIER COMIC, CONTINUE AFTER THE LAST ONE: ';

/** The characters a new comic keeps as they are; the model may only add new ones (REQ-499-6). */
function buildEarlierCharacters(characters: ReadonlyArray<CharacterPrompt> | undefined): string[] {
	if (!characters?.length) {
		return [];
	}

	return [
		`${EARLIER_CHARACTERS_PREFIX}${JSON.stringify(characters)}`,
		'KEEP CHARACTERS: Every character in CHARACTERS FROM THE EARLIER COMIC appears in "characters" unchanged: the same id, name and description. Add a new character only when the story needs one.',
	];
}

/** The panels the new comic picks up after; the story continues from the last of them. */
function buildEarlierPanels(panels: ReadonlyArray<PanelPrompt> | undefined): string[] {
	if (panels === undefined) {
		return [];
	}

	return [
		`${EARLIER_PANELS_PREFIX}${JSON.stringify(panels)}`,
		'CONTINUATION: The new panels follow on from the last panel of the earlier comic, with the same places, tone and story so far. Do not repeat its panels.',
	];
}

/** The panel-count line of an initial prompt: a quick strip's rule, the user's count, or the AI's choice. */
function panelCountRule(panelCount: number | undefined, layout: 'strip' | undefined): string[] {
	if (layout === 'strip') {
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
		answers,
		outline,
	}: {
		/** The outline the comic follows (#885). */
		outline?: StoryOutline | undefined;
		/** What the user answered about the story first (#884). */
		answers?: StoryAnswers | undefined;
		url?: string | undefined;
		story?: string | undefined;
		/** Undefined when the user left the count empty: the AI picks it (`PANEL_COUNT_AUTO_RULE`). */
		panelCount?: number | undefined;
		/** A quick strip picks its own count (`STRIP_PANEL_COUNT_RULE`) whatever `panelCount` says. */
		layout?: 'strip' | undefined;
		previousCharacters?: ReadonlyArray<CharacterPrompt> | undefined;
		previousPanels?: ReadonlyArray<PanelPrompt> | undefined;
	},
	style: ComicStyle,
	customStyle: string | undefined,
	globalInstructions = '',
	comicInstructions = '',
): string[] {
	return [
		INIT.WHAT,
		...(url ? [`${SOURCE_URL_PREFIX}${url}`] : []),
		...(story ? [`USER STORY: ${story}`] : []),
		...buildEarlierCharacters(previousCharacters),
		...buildEarlierPanels(previousPanels),
		...INIT.HOWS,
		// The outline's counts decide how many panels there are (#885).
		...panelCountRule(outline === undefined ? panelCount : outlinePanels(outline), layout),
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		...buildStoryAnswers(answers),
		...buildOutline(outline),
	];
}

const outlinePanels = (outline: StoryOutline) =>
	outline.reduce((sum, { panels }) => sum + panels, 0);

/** The outline the user settled on (#885): the panels follow it, page by page, in order. */
const buildOutline = (outline: StoryOutline | undefined): string[] =>
	outline === undefined
		? []
		: [
				`${OUTLINE_PREFIX}${outline
					.map(({ line, panels }, at) => `Page ${at + 1} (${panels} panels): ${line}`)
					.join(' | ')}`,
			];

const STORY_OUTLINE = {
	WHAT: 'Before a comic is written from the source below, read the source and outline the comic. You write no panels in this step.',
	HOWS: [
		'PAGES: In "pages", return one entry per page of the comic, in reading order. In "line", say in one short sentence what happens on that page. In "panels", say how many panels the page has: 1, 2 or 4.',
		'A WHOLE STORY: The pages together tell the story from its start to its end.',
		'OUTPUT LANGUAGE: Write the lines in the language of the source.',
	],
};

/** The source and what the user answered, for the outline before writing (#885). */
export function buildStoryOutlineMessages({
	panelCount,
	answers,
	...source
}: Parameters<typeof buildStoryQuestionsMessages>[0] & {
	panelCount?: number | undefined;
	answers?: StoryAnswers | undefined;
}): string[] {
	const [, ...rest] = buildStoryQuestionsMessages(source, STORY_OUTLINE.HOWS);
	return [
		STORY_OUTLINE.WHAT,
		...rest,
		...(panelCount === undefined
			? []
			: [`PANELS IN ALL: The pages have about ${panelCount} panels together.`]),
		...buildStoryAnswers(answers),
	];
}

const STORY_CHECK = {
	WHAT: 'A comic was just written, and nothing is drawn yet. Read its panels as a reader would and report what is wrong with the story. You write no comic in this step.',
	HOWS: [
		'WHAT TO REPORT: Only what a reader would notice: a character who appears with nothing said about who they are, more words in a panel than its bubbles and captions can hold, two panels that show the same moment, a jump in time that nothing explains. When nothing is wrong, return an empty "checks" array.',
		'FEW CHECKS: Return at most 3 checks, the ones that matter most first.',
		'EACH CHECK: In "problem", say in one short sentence what is wrong, naming the panel by its number. In "why", say in one short sentence what the reader misses. In "fix", name the fix in two to four words, as a button: "Shorten it".',
		'THE FIX: A fix rewrites the text of one panel. Set "panel" to that panel\'s number. Set "captions", "dialogue" and "scene" to that panel\'s new text, and to null for each one the fix leaves as it is. In "dialogue", "speaker" is the name of one of the CHARACTERS. A fix never adds, removes or moves a panel.',
		'OUTPUT LANGUAGE: Write everything in the language of the panels.',
	],
};

/** The comic's text as it was written, for the story check (#886). */
export function buildStoryCheckMessages({
	title,
	characters,
	panels,
	instructions = '',
}: StoryCheckInput): string[] {
	return [
		STORY_CHECK.WHAT,
		`TITLE: ${title}`,
		`CHARACTERS: ${characters.join(', ')}`,
		...panels.map((panel, at) => `PANEL ${at + 1}: ${JSON.stringify(panel)}`),
		...STORY_CHECK.HOWS,
		...(instructions === '' ? [] : [`USER INSTRUCTION: ${instructions}`]),
	];
}

/** What the text is called in its request; the three differ in what fits them. */
const SUGGESTED = {
	caption: {
		name: 'CAPTION',
		fits: 'A caption is the narrator: it says when, where or what the picture can not show, in one or two short sentences.',
	},
	line: {
		name: 'LINE',
		fits: 'A line is what the SPEAKER says in a speech bubble: keep their voice as it is in their other lines, and keep it short enough to fit a bubble.',
	},
	scene: {
		name: 'SCENE',
		fits: 'A scene says what the picture shows, for the artist who draws it: who is there, what they do and where, with no speech in it.',
	},
} as const;

const TEXT_SUGGESTIONS = {
	WHAT: 'One text of a comic panel is to be rewritten. Read it with the panel it is in and the panels around it, and suggest other ways to say it. You write no comic in this step.',
	HOWS: [
		'THREE WAYS: Return 3 suggestions in "suggestions", each a different way to say the same thing in the same place of the story: nothing in a suggestion contradicts the panels around it.',
		'EACH SUGGESTION: In "text", the new text alone, with no quotes around it and no speaker\'s name before it. In "note", one to three words on how it differs from the text as it is: "Shorter", "Sets the mood".',
		'OUTPUT LANGUAGE: Write the suggestions and the notes in the language of the text.',
	],
};

/** One text with its panel and the ones around it, for other ways to say it (#887). */
export function buildTextSuggestionsMessages({
	kind,
	text,
	speaker,
	title,
	panel,
	before,
	after,
	globalInstructions = '',
	comicInstructions = '',
}: TextSuggestionsInput): string[] {
	const { name, fits } = SUGGESTED[kind];
	return [
		TEXT_SUGGESTIONS.WHAT,
		`TITLE: ${title}`,
		...(before ? [`PANEL BEFORE: ${JSON.stringify(before)}`] : []),
		`PANEL: ${JSON.stringify(panel)}`,
		...(after ? [`PANEL AFTER: ${JSON.stringify(after)}`] : []),
		...(speaker === undefined ? [] : [`SPEAKER: ${speaker}`]),
		`${name}: ${text}`,
		fits,
		...TEXT_SUGGESTIONS.HOWS,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
	];
}

/** What the user answered about the story before it was written (#884). */
const buildStoryAnswers = (answers: StoryAnswers | undefined): string[] =>
	answers === undefined || answers.length === 0
		? []
		: [
				`${STORY_ANSWERS_PREFIX}${answers
					.map(({ question, answer }) => `${question} ${answer}`)
					.join(' | ')}`,
			];

const STORY_QUESTIONS = {
	WHAT: 'Before a comic is written from the source below, read the source and decide what to ask the user about the story. You write no comic in this step.',
	HOWS: [
		'FOUND: In "found", say in one short sentence what the source is about, as you read it.',
		'WHAT TO ASK: Ask only about choices that change the story and that the source leaves open: whose story it is, how it ends, what to leave out. When the source leaves nothing open, return an empty "questions" array.',
		'FEW QUESTIONS: Ask at most 3 questions, each short, with 2 or 3 short answers. Put the answer you recommend first.',
		'OUTPUT LANGUAGE: Write what you found, the questions and the answers in the language of the source.',
	],
};

/** The source as the comic's request will have it, for the questions before writing (#884). */
export function buildStoryQuestionsMessages(
	{
		url,
		story,
		globalInstructions = '',
		comicInstructions = '',
		previousCharacters,
		previousPanels,
	}: {
		url?: string | undefined;
		story?: string | undefined;
		globalInstructions?: string | undefined;
		comicInstructions?: string | undefined;
		previousCharacters?: ReadonlyArray<CharacterPrompt> | undefined;
		previousPanels?: ReadonlyArray<PanelPrompt> | undefined;
	},
	hows: ReadonlyArray<string> = STORY_QUESTIONS.HOWS,
): string[] {
	return [
		STORY_QUESTIONS.WHAT,
		...(url ? [`${SOURCE_URL_PREFIX}${url}`] : []),
		...(story ? [`USER STORY: ${story}`] : []),
		...buildEarlierCharacters(previousCharacters),
		...buildEarlierPanels(previousPanels),
		...hows,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
	];
}

export function buildCoverImageMessages({
	comic,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
	kids = false,
}: {
	comic: CoverPrompt;
	customStyle?: string | undefined;
	globalInstructions?: string | undefined;
	comicInstructions?: string | undefined;
	kids?: boolean | undefined;
}): string[] {
	return [
		COVER_IMAGE.WHAT,
		...COVER_IMAGE.HOWS,
		...(kids ? [KIDS_SAFE_RULE] : []),
		...buildStyleInstruction(comic.style, customStyle),
		`CHARACTERS: ${JSON.stringify(comic.characters)}`,
		`PANELS: ${JSON.stringify(comic.panels)}`,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
	];
}

type PanelMeta = Pick<
	Panel,
	'visualDescription' | 'dialogue' | 'captions' | 'place' | 'year' | 'season' | 'timeOfDay'
>;

/** What a panel shows and where and when it is set, one line each; a missing part has no line. */
function panelMeta(panel: PanelMeta): string[] {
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

export function buildPanelImageMessages({
	panel,
	instructions,
	characters,
	characterReferences = [],
	style,
	customStyle,
	globalInstructions = '',
	comicInstructions = '',
	kids = false,
}: {
	panel: PanelMeta;
	instructions: string;
	characters: ReadonlyArray<CharacterPrompt>;
	characterReferences?: ReadonlyArray<{ characterId: string; characterName: string }> | undefined;
	style: ComicStyle;
	customStyle?: string | undefined;
	globalInstructions?: string | undefined;
	comicInstructions?: string | undefined;
	/** A kids comic: kid-safe, and the child's looks are never rewritten (#756). */
	kids?: boolean | undefined;
}): string[] {
	const meta = panelMeta(panel);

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
		...(kids ? [KIDS_SAFE_RULE] : [LOOK_UPDATE_RULE]),
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		`USER INSTRUCTION: ${instructions}`,
	];
}

const PANEL_QUESTIONS = {
	WHAT: 'Before a comic panel image is drawn, read its brief and decide whether anything is unclear enough to ask the user about. You draw nothing in this step.',
	HOWS: [
		'PLAN: In "plan", say in one short sentence what you will draw: who, where, when and how it is framed.',
		'ONLY ASK WHEN UNCLEAR: Ask only about what is unclear in what you can see: the scene against a character\'s look, continuity with the panel before and the panel after (time of day, clothes, who is there), a character in the scene whose look is not attached, or a vague USER INSTRUCTION. When nothing is unclear, return an empty "questions" array.',
		'FEW QUESTIONS: Ask at most 3 questions, each short, with 2 or 3 short answers. Put the answer you recommend first.',
		'SCENE: For each answer, set "scene" to one short sentence to add to the scene description when the answer changes what the scene says. Set it to null when the scene stands as it is.',
		"OUTPUT LANGUAGE: Write the plan, the questions and the answers in the language of the panel's text.",
	],
};

/** Before a landscape is drawn from an approved portrait (#882): only the framing is open. */
const LANDSCAPE_FRAMING = {
	WHAT: 'The attached portrait image of a comic panel is approved. A landscape version will be drawn from it, with the same people, colours and moment in a wider frame. Decide whether to ask the user what the wider frame shows. You draw nothing in this step.',
	HOWS: [
		'PLAN: In "plan", say in one short sentence what the wider frame will show.',
		'ONE QUESTION AT MOST: Ask one short question about the framing only, with 2 or 3 short answers, when the scene leaves open what goes beside the portrait. Put the answer you recommend first. When the scene makes it plain, return an empty "questions" array.',
		'SCENE: Set "scene" to null for every answer.',
		"OUTPUT LANGUAGE: Write the plan, the question and the answers in the language of the panel's text.",
	],
};

/**
 * The brief as the image request will have it, with the panels around it, for the questions
 * before a drawing (#880). The current image, when there is one, is attached.
 */
export function buildPanelQuestionsMessages({
	panel,
	before,
	after,
	characters,
	attached,
	instructions,
	globalInstructions = '',
	comicInstructions = '',
	framing = false,
}: {
	panel: PanelMeta;
	before?: PanelMeta | undefined;
	after?: PanelMeta | undefined;
	characters: ReadonlyArray<CharacterPrompt>;
	attached: ReadonlyArray<string>;
	instructions: string;
	globalInstructions?: string | undefined;
	comicInstructions?: string | undefined;
	framing?: boolean | undefined;
}): string[] {
	const { WHAT, HOWS } = framing ? LANDSCAPE_FRAMING : PANEL_QUESTIONS;
	return [
		WHAT,
		...panelMeta(panel),
		...(before ? [`Panel before: ${panelMeta(before).join(' | ')}`] : []),
		...(after ? [`Panel after: ${panelMeta(after).join(' | ')}`] : []),
		`Characters in comic: ${JSON.stringify(characters)}`,
		`Looks attached as reference images: ${attached.length > 0 ? attached.join(', ') : 'none'}`,
		...HOWS,
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		`USER INSTRUCTION: ${instructions}`,
	];
}

const PANEL_REVIEW = {
	WHAT: 'A comic panel image was just drawn. Look at the attached image and check it against its brief. You draw nothing in this step.',
	HOWS: [
		"WHAT TO CHECK: The USER INSTRUCTION, the scene, each character's look as described (clothes, colours, hair, who is there), and continuity with the panel before and the panel after (time of day, clothes, who is there).",
		'CHECKS: Return 2 to 5 checks in "checks", each one short sentence in "text" about one thing you looked for. Set "ok" to true when the image matches it and false when it does not.',
		'ONLY WHAT A READER WOULD NOTICE: Report a miss only for something plainly visible and plainly different from what was asked for. When in doubt, it matches.',
		'FIX: For a miss, set "fix" to one short sentence that tells the artist what to change. For a match, set "fix" to null.',
		"OUTPUT LANGUAGE: Write the checks and the fixes in the language of the panel's text.",
	],
};

/** The check of a landscape drawn from an approved portrait (#882): do the two agree? */
const LANDSCAPE_REVIEW = {
	WHAT: 'A landscape version of a comic panel image was just drawn from its approved portrait. The first attached image is the landscape and the second is the portrait. Check the landscape against the portrait. You draw nothing in this step.',
	HOWS: [
		'WHAT TO CHECK: That the landscape shows the same people, with the same clothes, colours and hair, in the same moment and place as the portrait, and that what the wider frame adds fits the scene and the USER INSTRUCTION.',
		'CHECKS: Return 1 to 3 checks in "checks", each one short sentence in "text" about one thing you looked for. Set "ok" to true when the landscape agrees with the portrait and false when it does not.',
		'ONLY WHAT A READER WOULD NOTICE: Report a miss only for something plainly visible and plainly different from the portrait. When in doubt, it matches.',
		'FIX: For a miss, set "fix" to one short sentence that tells the artist what to change in the landscape. For a match, set "fix" to null.',
		"OUTPUT LANGUAGE: Write the checks and the fixes in the language of the panel's text.",
	],
};

/** The brief as the image request had it, for the check of the image it made (#881). */
export function buildPanelReviewMessages({
	panel,
	before,
	after,
	characters,
	attached,
	instructions,
	fromPortrait = false,
}: {
	panel: PanelMeta;
	before?: PanelMeta | undefined;
	after?: PanelMeta | undefined;
	characters: ReadonlyArray<CharacterPrompt>;
	attached: ReadonlyArray<string>;
	instructions: string;
	fromPortrait?: boolean | undefined;
}): string[] {
	const { WHAT, HOWS } = fromPortrait ? LANDSCAPE_REVIEW : PANEL_REVIEW;
	return [
		WHAT,
		...panelMeta(panel),
		...(before ? [`Panel before: ${panelMeta(before).join(' | ')}`] : []),
		...(after ? [`Panel after: ${panelMeta(after).join(' | ')}`] : []),
		`Characters in comic: ${JSON.stringify(characters)}`,
		`Looks attached as reference images: ${attached.length > 0 ? attached.join(', ') : 'none'}`,
		...HOWS,
		`USER INSTRUCTION: ${instructions}`,
	];
}

export function buildPanelMessages(
	index: number,
	panels: ReadonlyArray<PanelPrompt>,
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

/** Prefix of the hint line; the mock gateway reads the boxes back from it. */
export const CURRENT_BOXES_PREFIX = 'Current boxes, may be wrong: ';

const FIX_CROP = {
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
	current?: CharacterBoxes | undefined;
}): string[] {
	return [
		FIX_CROP.WHAT,
		`Image size: ${width}x${height}`,
		`Character: ${JSON.stringify(character)}`,
		...(current ? [`${CURRENT_BOXES_PREFIX}${JSON.stringify(current)}`] : []),
		...FIX_CROP.HOWS,
	];
}
