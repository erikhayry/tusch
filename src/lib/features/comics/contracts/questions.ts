// What the AI asks before it makes something (docs/canvas-editor/ai-loop/design.md): a few
// questions, each with a few answers, the first one its recommendation.
import { Schema } from 'effect';

/** The most questions one round asks. */
export const QUESTIONS_MAX = 3;

/** A question has two or three answers; with fewer there is nothing to choose. */
const ANSWERS_MIN = 2;
const ANSWERS_MAX = 3;

/** One question, with answers of the shape its round needs. */
export const questionOf = <Answer extends Schema.Top>(answer: Answer) =>
	Schema.Struct({ question: Schema.String, answers: Schema.Array(answer) });

/**
 * The questions worth showing, whatever the model returned: those with enough answers, cut to
 * the most a round asks, each with at most three answers.
 */
export const askable = <Question extends { readonly answers: ReadonlyArray<unknown> }>(
	questions: ReadonlyArray<Question>,
): Question[] =>
	questions
		.filter(({ answers }) => answers.length >= ANSWERS_MIN)
		.slice(0, QUESTIONS_MAX)
		.map((question) => ({ ...question, answers: question.answers.slice(0, ANSWERS_MAX) }));
