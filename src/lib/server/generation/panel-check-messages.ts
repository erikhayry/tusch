// The prompts about a drawing: the questions before it and the check after.
import type { CharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
import {
	type PanelMeta,
	buildComicInstructions,
	buildGlobalInstructions,
	panelMeta,
} from './message-rules';

const PANEL_QUESTIONS = {
	WHAT: 'Before a comic panel image is drawn, read its brief and ask the user about the choices that change the picture most. You draw nothing in this step.',
	HOWS: [
		'PLAN: In "plan", say in one short sentence what you will draw: who, where, when and how it is framed.',
		"ALWAYS ASK: Ask 2 or 3 questions, never none. Ask first about what is unclear in what you can see: the scene against a character's look, continuity with the panel before and the panel after (time of day, clothes, who is there), a character in the scene whose look is not attached, or a vague USER INSTRUCTION. When nothing is unclear, ask about what the brief leaves open: how close the frame is and from where it is seen, the exact moment, the mood and the light, what is around the characters.",
		'NOTHING ALREADY SAID: Never ask about what the brief, the style or the USER INSTRUCTION already says.',
		'ANSWERS: Keep each question short, with exactly 3 short answers that differ clearly. Give 2 only when a third would be filler. Put the answer you recommend first.',
		'SCENE: For each answer, set "scene" to one short sentence to add to the scene description when the answer changes what the scene says. Set it to null when the scene stands as it is.',
		"OUTPUT LANGUAGE: Write the plan, the questions and the answers in the language of the panel's text.",
	],
};

/** Before a landscape is drawn from an approved portrait (#882): only the framing is open. */
const LANDSCAPE_FRAMING = {
	WHAT: 'The attached portrait image of a comic panel is approved. A landscape version will be drawn from it, with the same people, colours and moment in a wider frame. Decide whether to ask the user what the wider frame shows. You draw nothing in this step.',
	HOWS: [
		'PLAN: In "plan", say in one short sentence what the wider frame will show.',
		'ONE QUESTION AT MOST: Ask one short question about the framing only, with exactly 3 short answers that differ clearly, when the scene leaves open what goes beside the portrait. Give 2 only when a third would be filler. Put the answer you recommend first. When the scene makes it plain, return an empty "questions" array.',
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
