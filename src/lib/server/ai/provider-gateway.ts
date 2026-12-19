// The production AiGateway: each call goes to the OpenAI or the Gemini gateway by the
// credentials' provider. Callers see only AiGateway, so no caller knows which provider serves them.
import { Effect, Layer } from 'effect';
import { HttpClient } from 'effect/http';
import { type AiProvider, OPENAI_PROVIDER } from '../../api/generation-access';
import { AiGateway } from './ai-gateway';
import { makeGeminiGateway } from './gemini-gateway';
import { openAiGateway } from './openai-gateway';

export const ProviderGatewayLive = Layer.effect(
	AiGateway,
	Effect.map(HttpClient.HttpClient, (http) => {
		const gemini = makeGeminiGateway(http);
		const gatewayFor = (provider: AiProvider) =>
			provider === OPENAI_PROVIDER ? openAiGateway : gemini;
		return AiGateway.of({
			models: (apiKey, provider) => gatewayFor(provider).models(apiKey, provider),
			upload: (photo, credentials) => gatewayFor(credentials.provider).upload(photo, credentials),
			deleteFile: (fileId, credentials) =>
				gatewayFor(credentials.provider).deleteFile(fileId, credentials),
			text: (request, credentials) => gatewayFor(credentials.provider).text(request, credentials),
			image: (request, credentials) => gatewayFor(credentials.provider).image(request, credentials),
			upload: (photo, credentials) => gatewayFor(credentials.provider).upload(photo, credentials),
			deleteFile: (fileId, credentials) =>
				gatewayFor(credentials.provider).deleteFile(fileId, credentials),
		});
	}),
);
