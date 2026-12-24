// What the mock gateway answers when asked for questions, an outline, a check or other ways to say
// a text, and its plain answers when there is nothing to say.
import type { OpenAiOutput } from '../ai-gateway';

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
				{ text: 'Late evening', scene: 'It is late evening, and the lamps are lit.' },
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
		{ text: 'More people', scene: null },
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
