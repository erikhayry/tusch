import { json } from '@sveltejs/kit';
import { z } from 'zod';
import {
	credentialsFromAuthorizationHeader,
	getAiGateway,
	IMAGE_MODEL_HEADER,
	modelsFromHeaders,
	TEXT_MODEL_HEADER,
} from '../ai/gateway';
import { createGenerationService, type GenerationService } from '../generation/generation-service';
import { parseValues, runOperation, type Failure } from './run-action';

const MISSING_KEY_MESSAGE = 'Send your OpenAI key as an Authorization: Bearer <key> header';
const MISSING_MODELS_MESSAGE = `Send your models as the ${TEXT_MODEL_HEADER} and ${IMAGE_MODEL_HEADER} headers`;

function failureResponse({ status, body }: Failure): Response {
	return json(body, { status });
}

/**
 * One generation step as a stateless JSON endpoint for scripts. The key comes
 * only from the Authorization header and the models from their own headers; they
 * are used for this request alone and nothing is stored. Both are checked before the
 * body is read, so no AI request is made without them.
 */
export async function generationEndpoint<T extends z.ZodType, R>(
	request: Request,
	schema: T,
	run: (service: GenerationService, values: z.output<T>) => Promise<R>,
): Promise<Response> {
	const credentials = credentialsFromAuthorizationHeader(request);
	if (!credentials) {
		return failureResponse({
			status: 401,
			body: { code: 'provider_auth', message: MISSING_KEY_MESSAGE },
		});
	}

	const models = modelsFromHeaders(request);
	if (!models) {
		return failureResponse({
			status: 400,
			body: { code: 'invalid_input', message: MISSING_MODELS_MESSAGE },
		});
	}

	let input: unknown;
	try {
		input = await request.json();
	} catch {
		return failureResponse({
			status: 400,
			body: { code: 'invalid_input', message: 'Request body must be JSON' },
		});
	}

	const parsed = parseValues(schema, input);
	if (!parsed.ok) {
		return failureResponse(parsed);
	}

	const service = createGenerationService(getAiGateway({ ...credentials, ...models }));
	const outcome = await runOperation(() => run(service, parsed.result));
	return outcome.ok ? json(outcome.result) : failureResponse(outcome);
}
