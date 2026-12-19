import { Config, Effect, Layer } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { HttpApiBuilder } from 'effect/http-api';
import { TuschApi } from '../api/tusch-api';
import type { AiGateway } from './ai/ai-gateway';
import { MockGatewayLive } from './ai/mock-gateway';
import { ProviderGatewayLive } from './ai/provider-gateway';
import { ComicsApiLive, SavedAccessLive } from './api/comics';
import { GenerateApiLive, GenerationAccessLive } from './api/generate';
import { NotFoundLive } from './api/not-found';
import { DecodedInputLive, SettingsApiLive } from './api/settings';
import { ErrorReporter, ErrorReporterLive, SilentReporter } from './error-reporter';
import { ServerIds } from './ids';

/** `PLAYWRIGHT_TEST=true` swaps in the mock gateway and nothing else (architecture.md). */
const AiGatewayLive = Layer.unwrap(
	Effect.map(Config.Boolean('PLAYWRIGHT_TEST').pipe(Config.withDefault(false)), (mocked) =>
		mocked ? MockGatewayLive : ProviderGatewayLive.pipe(Layer.provide(FetchHttpClient.layer)),
	),
);

/** The server with a given gateway and reporter; tests pass the mock gateway. */
export const makeServer = <E, F = never>(
	gateway: Layer.Layer<AiGateway, E>,
	reporter: Layer.Layer<ErrorReporter, F> = SilentReporter,
) =>
	Layer.mergeAll(
		HttpApiBuilder.layer(TuschApi).pipe(
			Layer.provide([
				SettingsApiLive.pipe(Layer.provide(gateway)),
				GenerateApiLive.pipe(Layer.provide([gateway, ServerIds.layer])),
				ComicsApiLive.pipe(Layer.provide([gateway, ServerIds.layer])),
			]),
			// Merged, not only provided: building the routes resolves the middleware too.
			Layer.provideMerge(
				Layer.mergeAll(GenerationAccessLive, SavedAccessLive, DecodedInputLive).pipe(
					Layer.provide(reporter),
				),
			),
		),
		NotFoundLive,
	);

export const ServerLive = makeServer(AiGatewayLive, ErrorReporterLive);
