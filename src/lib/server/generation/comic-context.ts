// What a comic is written from besides its source: an earlier comic, the user's answers about the
// story, and the outline. The mock gateway reads some lines back.
import type { CharacterPrompt, PanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
import type { StoryOutline } from '#lib/features/comics/contracts/story-outline.ts';
import type { StoryAnswers } from '#lib/features/comics/contracts/story-questions.ts';

/** Start of the line with the outline a comic is written from (#885). */
export const OUTLINE_PREFIX =
	"OUTLINE, FOLLOW IT PAGE BY PAGE, WITH EACH PAGE'S NUMBER OF PANELS: ";

/** Start of the line with what the user answered about the story (#884); the mock reads it. */
export const STORY_ANSWERS_PREFIX = 'THE USER DECIDED THIS ABOUT THE STORY, FOLLOW IT: ';

/** Start of the earlier comic's characters line; the E2E mock reads them back from it (REQ-499-6). */
export const EARLIER_CHARACTERS_PREFIX = 'CHARACTERS FROM THE EARLIER COMIC: ';
/** Start of the earlier comic's panels line, sent only when the story continues (REQ-499-4). */
export const EARLIER_PANELS_PREFIX = 'PANELS OF THE EARLIER COMIC, CONTINUE AFTER THE LAST ONE: ';

/** Start of the lines with a long comic's characters and panels so far (#1074). */
export const CHARACTERS_SO_FAR_PREFIX = 'CHARACTERS SO FAR: ';
export const PANELS_SO_FAR_PREFIX = 'PANELS SO FAR, CONTINUE AFTER THE LAST ONE: ';
/** Start of the earlier comic's panels line in a later part (#1129). */
export const EARLIER_STORY_PANELS_PREFIX = 'PANELS OF THE EARLIER COMIC, BEFORE THIS ONE: ';

/** A long comic as far as it is written, for the part that goes on from it (#1074). */
export const buildComicSoFar = ({
	title,
	characters,
	panels,
}: {
	readonly title: string;
	readonly characters: ReadonlyArray<CharacterPrompt>;
	readonly panels: ReadonlyArray<PanelPrompt>;
}): string[] => [
	`COMIC TITLE: ${title}`,
	`${CHARACTERS_SO_FAR_PREFIX}${JSON.stringify(characters)}`,
	'NEW CHARACTERS ONLY: Use the characters in CHARACTERS SO FAR by their ids. Return in "characters" only a character these panels bring into the story for the first time, or an empty array.',
	`${PANELS_SO_FAR_PREFIX}${JSON.stringify(panels)}`,
	'CONTINUATION: The new panels follow on from the last panel in PANELS SO FAR, with the same places, tone and story. Do not repeat its panels.',
];

/** The characters a new comic keeps as they are; the model may only add new ones (REQ-499-6). */
export function buildEarlierCharacters(
	characters: ReadonlyArray<CharacterPrompt> | undefined,
): string[] {
	if (!characters?.length) {
		return [];
	}

	return [
		`${EARLIER_CHARACTERS_PREFIX}${JSON.stringify(characters)}`,
		'KEEP CHARACTERS: Every character in CHARACTERS FROM THE EARLIER COMIC appears in "characters" unchanged: the same id, name and description. Add a new character only when the story needs one.',
	];
}

/** The panels the new comic picks up after; the story continues from the last of them. */
export function buildEarlierPanels(panels: ReadonlyArray<PanelPrompt> | undefined): string[] {
	if (panels === undefined) {
		return [];
	}

	return [
		`${EARLIER_PANELS_PREFIX}${JSON.stringify(panels)}`,
		'CONTINUATION: The new panels follow on from the last panel of the earlier comic, with the same places, tone and story so far. Do not repeat its panels.',
	];
}

/**
 * The earlier comic's panels as a later part of a continued episode has them (#1129). The part
 * goes on from its own last panel, so these are context only and must not be repeated.
 */
export function buildEarlierStoryPanels(panels: ReadonlyArray<PanelPrompt> | undefined): string[] {
	if (!panels?.length) {
		return [];
	}

	return [
		`${EARLIER_STORY_PANELS_PREFIX}${JSON.stringify(panels)}`,
		'CONTEXT ONLY: These panels came before this comic. Do not repeat them: the new panels follow on from PANELS SO FAR.',
	];
}

/** The outline the user settled on (#885): the panels follow it, page by page, in order. */
export const buildOutline = (outline: StoryOutline | undefined): string[] =>
	outline === undefined
		? []
		: [
				`${OUTLINE_PREFIX}${outline
					.map(({ line, panels }, at) => `Page ${at + 1} (${panels} panels): ${line}`)
					.join(' | ')}`,
			];

/** What the user answered about the story before it was written (#884). */
export const buildStoryAnswers = (answers: StoryAnswers | undefined): string[] =>
	answers === undefined || answers.length === 0
		? []
		: [
				`${STORY_ANSWERS_PREFIX}${answers
					.map(({ question, answer }) => `${question} ${answer}`)
					.join(' | ')}`,
			];
