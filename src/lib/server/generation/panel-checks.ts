// What the AI says about a drawing: its questions before it, and what matches the brief after.
import { Effect } from 'effect';
import { askable } from '#lib/features/comics/contracts/questions.ts';
import {
	type PanelQuestionsInput,
	type PanelQuestionsResult,
	PanelQuestionsResultSchema,
} from '#lib/features/panels/contracts/panel-questions.ts';
import {
	type PanelReviewInput,
	type PanelReviewResult,
	PanelReviewResultSchema,
	reportable,
} from '#lib/features/panels/contracts/panel-review.ts';
import { type AiCredentials, AiGateway, TEXT_SCHEMA } from '../ai/ai-gateway';
import { readAnswer } from './ai-output';
import { buildPanelQuestionsMessages, buildPanelReviewMessages } from './panel-check-messages';
import { toGenerationError } from './results';

const NOTHING_TO_ASK: PanelQuestionsResult = { plan: '', questions: [] };

/**
 * The questions before a drawing (#880). An answer that can't be read counts as nothing to
 * ask, never as an error: the empty plan tells the box that the brief couldn't be read (#980).
 */
export const askPanelQuestions = Effect.fn('askPanelQuestions')(function* (
	input: PanelQuestionsInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.panelQuestions,
				responseSchema: PanelQuestionsResultSchema,
				messages: buildPanelQuestionsMessages(input),
				...(input.image !== undefined && { imageUrls: [input.image] }),
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { plan, questions } = yield* readAnswer(PanelQuestionsResultSchema, output).pipe(
		Effect.orElseSucceed(() => NOTHING_TO_ASK),
	);
	// Before a landscape only the framing is open, and it is asked about once (#882).
	return { plan, questions: askable(questions).slice(0, input.framing ? 1 : undefined) };
});

const NOTHING_TO_REPORT: PanelReviewResult = { checks: [] };

/**
 * The check after a drawing (#881): the model looks at the new image against its brief. An
 * answer that can't be read counts as nothing to report, never as a failure the user sees.
 */
export const reviewPanelImage = Effect.fn('reviewPanelImage')(function* (
	input: PanelReviewInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.panelReview,
				responseSchema: PanelReviewResultSchema,
				messages: buildPanelReviewMessages({
					...input,
					fromPortrait: input.portrait !== undefined,
				}),
				imageUrls: [input.image, ...(input.portrait === undefined ? [] : [input.portrait])],
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const { checks } = yield* readAnswer(PanelReviewResultSchema, output).pipe(
		Effect.orElseSucceed(() => NOTHING_TO_REPORT),
	);
	return { checks: reportable(checks) };
});
