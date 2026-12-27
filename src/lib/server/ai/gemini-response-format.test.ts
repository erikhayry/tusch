// What the Gemini gateway sends (#1054): every answer the app reads is asked for as JSON in
// its schema. The two calls that can take no schema, the web search and the drawing, are each
// followed by one that has it. Never the real API (docs/rules/testing.md).
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { ANSWERS } from '../generation/answer-schemas';
import { CreateImageSchema } from '../generation/ai-output';
import { IMAGE_SCHEMA, IMAGE_SIZE } from './ai-gateway';
import { credentials, type Json, json, type Responder, type Seen, withGemini } from './gemini-fake';

const PNG =
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const answer = (parts: ReadonlyArray<Json>) =>
	json({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] });

const isDrawing = ({ url }: Seen) => url.pathname.includes(credentials.imageModel);

/** A picture from the image model, and text from the text model. */
const respond: Responder = (seen) =>
	isDrawing(seen)
		? answer([{ inlineData: { mimeType: 'image/png', data: PNG } }])
		: answer([{ text: '{"data":null}' }]);

const configOf = (seen: Seen | undefined) => (seen?.body?.generationConfig ?? {}) as Json;

const assertJsonInSchema = (seen: Seen | undefined) => {
	const config = configOf(seen);
	assert.strictEqual(config.responseMimeType, 'application/json');
	assert.property((config.responseJsonSchema as Json | undefined)?.properties, 'data');
};

describe('Gemini gateway response format (#1054)', () => {
	for (const [name, schema] of ANSWERS) {
		const request = { schemaName: name, responseSchema: schema, messages: ['Tell it.'] };

		it.effect(`${name}: asks for JSON in its schema`, () =>
			Effect.gen(function* () {
				const { seen } = yield* withGemini(respond, (gateway) =>
					gateway.text(request, credentials),
				);
				assert.lengthOf(seen, 1);
				assertJsonInSchema(seen[0]);
			}),
		);

		it.effect(`${name}: after a web search, the answer is asked for as JSON in its schema`, () =>
			Effect.gen(function* () {
				const { seen } = yield* withGemini(respond, (gateway) =>
					gateway.text({ ...request, webSearch: true }, credentials),
				);
				assert.lengthOf(seen, 2);
				// The search takes no schema; its notes go to the call that has it.
				assert.notProperty(configOf(seen[0]), 'responseMimeType');
				assertJsonInSchema(seen[1]);
			}),
		);
	}

	it.effect('a drawing is described as JSON in its schema by a second call', () =>
		Effect.gen(function* () {
			const { seen } = yield* withGemini(respond, (gateway) =>
				gateway.image(
					{
						schemaName: IMAGE_SCHEMA,
						responseSchema: CreateImageSchema,
						messages: ['Draw it.'],
						size: IMAGE_SIZE.portrait,
						imageUrls: [],
					},
					credentials,
				),
			);
			assert.lengthOf(seen, 2);
			assert.notProperty(configOf(seen[0]), 'responseMimeType');
			assertJsonInSchema(seen[1]);
		}),
	);
});
