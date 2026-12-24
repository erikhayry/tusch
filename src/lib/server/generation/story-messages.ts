// The prompts about a comic's text: the questions and the outline before it is written, the check
// after, and other ways to say one text.
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { StoryCheckInput } from '#lib/features/comics/contracts/story-check.ts';
import type { TextSuggestionsInput } from '#lib/features/panels/contracts/text-suggestions.ts';
import type { StoryAnswers } from '#lib/features/comics/contracts/story-questions.ts';
import { buildEarlierCharacters, buildEarlierPanels, buildStoryAnswers } from './comic-context';
import {
	SOURCE_URL_PREFIX,
	buildComicInstructions,
	buildGlobalInstructions,
} from './message-rules';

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

const STORY_QUESTIONS = {
	WHAT: 'Before a comic is written from the source below, read the source and decide what to ask the user about the story. You write no comic in this step.',
	HOWS: [
		'FOUND: In "found", say in one short sentence what the source is about, as you read it.',
		'WHAT TO ASK: Ask only about choices that change the story and that the source leaves open: whose story it is, how it ends, what to leave out. When the source leaves nothing open, return an empty "questions" array.',
		'FEW QUESTIONS: Ask at most 3 questions, each short, with exactly 3 short answers that differ clearly. Give 2 only when a third would be filler. Put the answer you recommend first.',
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
