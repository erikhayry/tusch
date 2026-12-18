import { Config, Effect, Layer } from 'effect';
import { HttpApiBuilder } from 'effect/http-api';
import { TuschApi } from '../api/tusch-api';
import type { AiGateway } from './ai/ai-gateway';
import { MockGatewayLive } from './ai/mock-gateway';
import { OpenAiGatewayLive } from './ai/openai-gateway';
import { ComicsApiLive, SavedAccessLive } from './api/comics';
import { GenerateApiLive, GenerationAccessLive } from './api/generate';
import { NotFoundLive } from './api/not-found';
import { DecodedInputLive, SettingsApiLive } from './api/settings';
import { ServerIds } from './ids';

/** `PLAYWRIGHT_TEST=true` swaps in the mock gateway and nothing else (architecture.md). */
const AiGatewayLive = Layer.unwrap(
	Effect.map(Config.Boolean('PLAYWRIGHT_TEST').pipe(Config.withDefault(false)), (mocked) =>
		mocked ? MockGatewayLive : OpenAiGatewayLive,
	),
);

/** The server with a given gateway; tests pass the mock one. */
export const makeServer = <E>(gateway: Layer.Layer<AiGateway, E>) =>
	Layer.mergeAll(
		HttpApiBuilder.layer(TuschApi).pipe(
			Layer.provide([
				SettingsApiLive.pipe(Layer.provide(gateway)),
				GenerateApiLive.pipe(Layer.provide([gateway, ServerIds.layer])),
				ComicsApiLive.pipe(Layer.provide([gateway, ServerIds.layer])),
			]),
			// Merged, not only provided: building the routes resolves the middleware too.
			Layer.provideMerge(Layer.mergeAll(GenerationAccessLive, SavedAccessLive, DecodedInputLive)),
		),
		NotFoundLive,
	);

export const ServerLive = makeServer(AiGatewayLive);
