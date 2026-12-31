// The prompts that write a comic, a panel or a style, as v1 wrote them: each instruction is one
// message. The mock gateway reads some lines back (the panel count, the earlier characters), so a
// change to a marked constant changes what E2E proves.
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import {
	type MorePanelsInput,
	partRange,
	totalPanels,
} from '#lib/features/comics/contracts/more-panels.ts';
import { type StoryOutline, outlinePanels } from '#lib/features/comics/contracts/story-outline.ts';
import type { StoryAnswers } from '#lib/features/comics/contracts/story-questions.ts';
import type { ComicStyle } from '#lib/types/comic.ts';
import {
	GLOBAL_HOWS,
	NO_ART_STYLE_RULE,
	SOURCE_URL_PREFIX,
	buildComicInstructions,
	buildGlobalInstructions,
	buildPanelInstruction,
	buildStyleInstruction,
} from './message-rules';
import {
	buildComicSoFar,
	buildEarlierCharacters,
	buildEarlierPanels,
	buildEarlierStoryPanels,
	buildOutline,
	buildStoryAnswers,
} from './comic-context';

const INIT = {
	WHAT: 'Create a structured comic script based on the attached URL and context.',
	HOWS: [...GLOBAL_HOWS.PANEL, ...GLOBAL_HOWS.COMIC],
};

const MORE_PANELS_WHAT =
	'Write the next panels of a comic script that is written in parts, based on the attached URL and context.';

/** Start of the panel count line; the E2E mock reads the count from it. */
export const PANEL_COUNT_PREFIX = 'PANEL COUNT: Generate exactly ';

/**
 * Used in place of the count line when the user leaves the count empty (REQ-506-1). The E2E
 * mock checks for it, so a request without it gets no panels.
 */
export const PANEL_COUNT_AUTO_RULE =
	'PANEL COUNT: Choose the number of panels yourself, from 1 to 30, so that they fit the source, the USER STORY and the instructions, and form a cohesive narrative arc.';

/** A quick strip: the model picks 3 or 4 short panels; the server keeps at most 4. */
export const STRIP_PANEL_COUNT_RULE =
	'PANEL COUNT: Choose 3 or 4 panels yourself, like a newspaper strip: a short story with a clear beginning and end, that fits the source, the USER STORY and the instructions.';

const PANEL = {
	WHAT: 'Insert a new comic panel script into an existing comic sequence.',
	HOWS: [
		'INDEX INSERTION: The panel must be inserted at the exact 0-based array index provided. Subsequent panels will shift right.',
		'CONTINUITY: Cross-reference surrounding panels (previous and next) to maintain logical visual continuity, tone, and character positioning.',
		...GLOBAL_HOWS.PANEL,
	],
};

/** The user's few words for a custom style; the E2E mock builds its answer from them (REQ-602-1). */
export const STYLE_WORDS_PREFIX = 'STYLE WORDS: ';

const STYLE_DESCRIPTION = {
	WHAT: 'WHAT: Write a comic art style from the few words given in STYLE WORDS.',
	HOWS: [
		'RULES: Write one to three sentences that keep the meaning of the words and describe the drawing: line, colour, light, texture and mood. Keep it under 500 characters. Return it as "description".',
		'NAME: Give the style a short name of at most 4 words, under 40 characters. Return it as "name".',
	],
};

export function buildStyleDescriptionMessages(words: string): string[] {
	return [STYLE_DESCRIPTION.WHAT, `${STYLE_WORDS_PREFIX}${words}`, ...STYLE_DESCRIPTION.HOWS];
}

/** The panels one part of a long comic writes, and where they are in it (#1074). */
function partRule(total: number, part: number): string[] {
	const range = partRange(total, part);
	if (range === null) {
		return [];
	}
	const { from, to } = range;
	return [
		`${PANEL_COUNT_PREFIX}${to - from + 1} sequential panels: panels ${from} to ${to} of a comic with ${total} panels.`,
		to < total
			? `PACE: The rest of the comic is written later. Tell only the part of the story that belongs in panels ${from} to ${to}, and do not end the story.`
			: 'PACE: These are the last panels of the comic. Bring the story to its end.',
	];
}

/** The panel-count line of an initial prompt: a quick strip's rule, the user's count, or the AI's choice. */
function panelCountRule(
	panelCount: number | undefined,
	layout: 'strip' | undefined,
	inParts: boolean,
): string[] {
	if (layout === 'strip') {
		return [STRIP_PANEL_COUNT_RULE];
	}
	if (inParts && panelCount !== undefined) {
		return partRule(panelCount, 0);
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
		inParts = false,
	}: {
		/** Only a long comic's first panels are written (#1074). */
		inParts?: boolean | undefined;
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
		...panelCountRule(outline === undefined ? panelCount : outlinePanels(outline), layout, inParts),
		...buildStyleInstruction(style, customStyle),
		...buildGlobalInstructions(globalInstructions),
		...buildComicInstructions(comicInstructions),
		...buildStoryAnswers(answers),
		...buildOutline(outline),
	];
}

/** A later part of a long comic: its source and instructions, the comic so far, and its panels. */
export function buildMorePanelsMessages({ request, part, ...soFar }: MorePanelsInput): string[] {
	const { url, story, answers, outline, previousPanels } = request;
	return [
		MORE_PANELS_WHAT,
		...(url ? [`${SOURCE_URL_PREFIX}${url}`] : []),
		...(story ? [`USER STORY: ${story}`] : []),
		...buildEarlierStoryPanels(previousPanels),
		...buildComicSoFar(soFar),
		...GLOBAL_HOWS.PANEL,
		NO_ART_STYLE_RULE,
		...partRule(totalPanels(request) ?? 0, part),
		...buildGlobalInstructions(request.globalInstructions ?? ''),
		...buildComicInstructions(request.comicInstructions ?? ''),
		...buildStoryAnswers(answers),
		...buildOutline(outline),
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
