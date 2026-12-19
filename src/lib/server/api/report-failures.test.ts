import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { MockGatewayLive } from '../ai/mock-gateway';
import { ErrorReporter, type ErrorReport } from '../error-reporter';
import { makeServer } from '../layers';
import { SETTINGS_COOKIE } from './settings';

const STORY = 'A small fox finds a lantern in the woods and lights the way home.';
const KEY = 'sk-test-0123456789abcdef';

/** A server whose reports land in a list, and one request to it with the saved cookies. */
const serverWithReports = () => {
	const reports: ErrorReport[] = [];
	const reporter = Layer.succeed(ErrorReporter, {
		report: (report) => Effect.sync(() => void reports.push(report)),
	});
	const { handler } = HttpRouter.toWebHandler(
		makeServer(MockGatewayLive, reporter).pipe(Layer.provide(HttpServer.layerServices)),
	);
	const create = (body: unknown, textModel = 'gpt-test') =>
		Effect.promise(async () => {
			const cookies = {
				[SETTINGS_COOKIE.key]: KEY,
				[SETTINGS_COOKIE.textModel]: textModel,
				[SETTINGS_COOKIE.imageModel]: 'gpt-image-test',
			};
			const response = await handler(
				new Request('http://localhost/api/comics', {
					method: 'POST',
					headers: {
						'content-type': 'application/json',
						cookie: Object.entries(cookies)
							.map(([name, value]) => `${name}=${value}`)
							.join('; '),
					},
					body: JSON.stringify(body),
				}),
			);
			return response.status;
		});
	return { reports, create };
};

describe('Reporting failures (REQ-185-3)', () => {
	it.effect('reports an upstream failure with only its code and message', () =>
		Effect.gen(function* () {
			const { reports, create } = serverWithReports();
			const status = yield* create({ story: `${STORY} mock-error:upstream`, style: 'anime' });
			assert.strictEqual(status, 502);
			assert.deepStrictEqual(reports, [
				{ kind: 'provider_error', message: 'AI provider request failed (HTTP 500)' },
			]);
			assert.notInclude(JSON.stringify(reports), STORY);
			assert.notInclude(JSON.stringify(reports), KEY);
		}),
	);

	it.effect('reports an AI answer the app cannot use', () =>
		Effect.gen(function* () {
			const { reports, create } = serverWithReports();
			const status = yield* create({ story: `${STORY} mock-error:invalid-text`, style: 'anime' });
			assert.strictEqual(status, 502);
			assert.deepStrictEqual(
				reports.map(({ kind }) => kind),
				['invalid_ai_response'],
			);
		}),
	);

	it.effect('reports a comic the AI made no panels for (REQ-762-2)', () =>
		Effect.gen(function* () {
			const { reports, create } = serverWithReports();
			const status = yield* create({ story: `${STORY} mock-error:no-panels`, style: 'anime' });
			assert.strictEqual(status, 502);
			assert.deepStrictEqual(
				reports.map(({ kind }) => kind),
				['ai_no_panels'],
			);
		}),
	);

	it.effect.each([
		['a rejected key', 'mock-error:auth'],
		['a missing permission', 'mock-error:permission'],
		['a rate limit', 'mock-error:rate-limit'],
	])('reports nothing for %s', ([, marker]) =>
		Effect.gen(function* () {
			const { reports, create } = serverWithReports();
			const status = yield* create({ story: `${STORY} ${marker}`, style: 'anime' });
			assert.oneOf(status, [401, 403, 429]);
			assert.deepStrictEqual(reports, []);
		}),
	);

	it.effect('reports nothing for invalid input', () =>
		Effect.gen(function* () {
			const { reports, create } = serverWithReports();
			assert.strictEqual(yield* create({ style: 'anime' }), 400);
			assert.deepStrictEqual(reports, []);
		}),
	);
});
