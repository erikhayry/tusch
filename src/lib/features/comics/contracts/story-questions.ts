// What the AI asks before it writes a comic (#884): it reads the source, says in one line
// what it found, and asks about the story: whose it is, how it ends, what to leave out.
import { Schema } from 'effect';
import { questionOf, QUESTIONS_MAX } from './questions';

/** How long a question or an answer sent back with the comic's request may be. */
export const STORY_ANSWER_MAX_LENGTH = 300;

const AnswerText = Schema.String.check(Schema.isMaxLength(STORY_ANSWER_MAX_LENGTH));

/** The questions the user was asked, each with the answer they picked. */
export const StoryAnswersSchema = Schema.Array(
	Schema.Struct({ question: AnswerText, answer: AnswerText }),
).check(Schema.isMaxLength(QUESTIONS_MAX));
export type StoryAnswers = typeof StoryAnswersSchema.Type;

const StoryQuestionSchema = questionOf(Schema.String);

/** `questions` is empty when the story is plain: the comic is then written at once. */
export const StoryQuestionsResultSchema = Schema.Struct({
	found: Schema.String,
	questions: Schema.Array(StoryQuestionSchema),
});
export type StoryQuestionsResult = typeof StoryQuestionsResultSchema.Type;
