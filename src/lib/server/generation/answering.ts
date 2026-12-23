// For the use cases' tests: a key, and a gateway that gives the answer a test hands it.
import { Effect, Layer } from 'effect';
import type { AiCredentials } from '../../api/generation-access';
import { OPENAI_PROVIDER } from '../../features/settings/contracts/provider';
import { AiGateway, type AiTextRequest } from '../ai/ai-gateway';
import { MockGatewayLive } from '../ai/mock-gateway';

export const CREDENTIALS: AiCredentials = {
	provider: OPENAI_PROVIDER,
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};

/** A gateway whose text answer is `output`, whatever it is asked. */
export const answering = (output: unknown, seen: AiTextRequest[] = []) =>
	Layer.effect(
		AiGateway,
		Effect.gen(function* () {
			const mock = yield* AiGateway;
			return AiGateway.of({
				...mock,
				text: (request) =>
					Effect.sync(() => seen.push(request)).pipe(
						Effect.as({
							output: [
								{
									type: 'message',
									content: [{ type: 'output_text', text: JSON.stringify(output) }],
								},
							],
						}),
					),
			});
		}),
	).pipe(Layer.provide(MockGatewayLive));
