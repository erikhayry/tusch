import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { handler } from './web-handler';

const send = (method: string, path: string) =>
	Effect.promise(async () => {
		const response = await handler(new Request(`http://localhost${path}`, { method }));
		return {
			status: response.status,
			type: response.headers.get('content-type'),
			body: (await response.json()) as unknown,
		};
	});

describe('paths no endpoint has (REQ-033)', () => {
	it.effect.each([
		['POST', '/api/create-comic'],
		['GET', '/api/nowhere/at/all'],
		['DELETE', '/api/settings/status'],
	])('%s %s answers 404 as JSON', ([method, path]) =>
		Effect.gen(function* () {
			const answer = yield* send(method, path);
			assert.strictEqual(answer.status, 404);
			assert.include(answer.type ?? '', 'application/json');
			assert.deepInclude(answer.body, { code: 'not_found' });
		}),
	);

	it.effect('a real endpoint still answers', () =>
		Effect.gen(function* () {
			assert.strictEqual((yield* send('GET', '/api/settings/status')).status, 200);
		}),
	);
});
