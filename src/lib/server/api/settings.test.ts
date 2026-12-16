import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { handler } from './web-handler';

const status = (headers: Record<string, string> = {}) =>
	Effect.promise(async () => {
		const response = await handler(
			new Request('http://localhost/api/settings/status', { headers }),
		);
		return { code: response.status, body: (await response.json()) as unknown };
	});

describe('GET /api/settings/status', () => {
	it.effect('says no key is set when the request has no key cookie', () =>
		Effect.gen(function* () {
			assert.deepStrictEqual(yield* status(), { code: 200, body: { hasKey: false } });
		}),
	);

	it.effect('says a key is set, without the key, when the key cookie is sent', () =>
		Effect.gen(function* () {
			const { body } = yield* status({ cookie: 'tusch_openai_key=sk-test-secret' });
			assert.deepStrictEqual(body, { hasKey: true });
		}),
	);
});
