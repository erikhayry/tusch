// The later parts of a long comic (#1074), each a request of its own.
import { Effect } from 'effect';
import { AiNoPanelsError } from '#lib/api/api-error.ts';
import {
	type MorePanelsInput,
	MorePanelsResultSchema,
	PART_PANELS,
} from '#lib/features/comics/contracts/more-panels.ts';
import { type AiCredentials, AiGateway, TEXT_SCHEMA } from '../ai/ai-gateway';
import { ServerIds } from '../ids';
import { MorePanelsAnswerSchema, readAnswer } from './ai-output';
import { buildMorePanelsMessages } from './messages';
import { asResult, toGenerationError } from './results';

export const writeMorePanels = Effect.fn('writeMorePanels')(function* (
	input: MorePanelsInput,
	credentials: AiCredentials,
) {
	const gateway = yield* AiGateway;
	const ids = yield* ServerIds;
	const output = yield* gateway
		.text(
			{
				schemaName: TEXT_SCHEMA.morePanels,
				responseSchema: MorePanelsAnswerSchema,
				messages: buildMorePanelsMessages(input),
				// Each part reads the article itself, as the first one did (REQ-762-1).
				webSearch: input.request.url !== undefined,
			},
			credentials,
		)
		.pipe(Effect.mapError(toGenerationError));
	const answer = yield* readAnswer(MorePanelsAnswerSchema, output);
	if (answer.panels.length === 0) {
		return yield* new AiNoPanelsError({ code: 'ai_no_panels', message: 'the part has no panels' });
	}
	// The comic keeps the characters it has as they are, whatever the model sends back.
	const known = new Set(input.characters.map(({ id }) => id));
	const panels = yield* Effect.forEach(answer.panels.slice(0, PART_PANELS), (panel) =>
		Effect.map(ids.next, (id) => ({ ...panel, id })),
	);
	return yield* asResult(MorePanelsResultSchema, {
		characters: answer.characters
			.filter(({ id }) => !known.has(id))
			.map((character) => ({ ...character, images: [] })),
		panels,
	});
});
