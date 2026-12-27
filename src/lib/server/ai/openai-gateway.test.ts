// What the OpenAI gateway sends (#1054): every answer the app reads is asked for as JSON in
// its schema. Never the real API (docs/rules/testing.md, "AI is always mocked").
import { assert, describe, it } from '@effect/vitest';
import { ANSWERS } from '../generation/answer-schemas';
import { CreateImageSchema } from '../generation/ai-output';
import { type AiCredentials, IMAGE_SCHEMA, IMAGE_SIZE } from './ai-gateway';
import { imageParams, textParams } from './openai-gateway';

const CREDENTIALS: AiCredentials = {
	provider: 'openai',
	apiKey: 'sk-test',
	textModel: 'gpt-test',
	imageModel: 'gpt-image-test',
};

type Format = { type?: string; name?: string; strict?: boolean; schema?: Record<string, unknown> };

/** The SDK's format is a union; only its JSON schema member has these keys. */
const assertStrictJson = (sent: unknown, name: string) => {
	const format = sent as Format | undefined;
	assert.strictEqual(format?.type, 'json_schema');
	assert.strictEqual(format?.name, name);
	assert.isTrue(format?.strict);
	assert.strictEqual(format?.schema?.additionalProperties, false);
	assert.property(format?.schema?.properties, 'data');
};

describe('OpenAI gateway response format (#1054)', () => {
	for (const [name, schema] of ANSWERS) {
		it(`${name}: asks for JSON in its schema, strict`, () => {
			const request = { schemaName: name, responseSchema: schema, messages: ['Tell it.'] };
			assertStrictJson(textParams(request, CREDENTIALS).text?.format, name);
			// A web search is a tool beside the format, never in place of it.
			const searching = textParams({ ...request, webSearch: true }, CREDENTIALS);
			assert.deepStrictEqual(searching.tools, [{ type: 'web_search' }]);
			assertStrictJson(searching.text?.format, name);
		});
	}

	it('an image request asks for its description as JSON in its schema, strict', () => {
		const params = imageParams(
			{
				schemaName: IMAGE_SCHEMA,
				responseSchema: CreateImageSchema,
				messages: ['Draw it.'],
				size: IMAGE_SIZE.portrait,
				imageUrls: [],
			},
			CREDENTIALS,
		);
		assertStrictJson(params.text?.format, IMAGE_SCHEMA);
		assert.deepStrictEqual(params.tool_choice, { type: 'image_generation' });
	});
});
