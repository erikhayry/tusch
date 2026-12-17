import { expect } from '@playwright/test';
import { HttpApi } from 'effect/http-api';
import { TuschApi } from '#lib/api/tusch-api.ts';
import { Then, When } from '../../bdd';

/** Every endpoint the API definition has: the client the UI uses is derived from it. */
function endpoints() {
	const found: { method: string; path: string }[] = [];
	HttpApi.reflect(TuschApi, {
		onGroup: () => {},
		onEndpoint: ({ endpoint }) => {
			found.push({ method: endpoint.method, path: endpoint.path });
		},
	});
	return found;
}

/**
 * Paths no endpoint has: v1's form actions and routes, the other methods on a real
 * endpoint, and a made-up one.
 */
const OTHERS = [
	{ method: 'POST', path: '/api/create-comic' },
	{ method: 'POST', path: '/api/create-panel-image' },
	{ method: 'POST', path: '/api/settings' },
	{ method: 'GET', path: '/api/comics' },
	{ method: 'GET', path: '/api/nowhere/at/all' },
];

When(
	'a client sends a request to each path under {string}',
	async ({ request, ctx }, root: string) => {
		const listed = endpoints();
		expect(listed.every(({ path }) => path.startsWith(root))).toBe(true);
		// Every listed path under a method it doesn't have answers as an unlisted one. A path
		// may have two endpoints (GET and POST), so a method it has is never counted.
		const wrongMethods = listed
			.map(({ method, path }) => ({ method: method === 'GET' ? 'DELETE' : 'GET', path }))
			.filter(
				(other) =>
					!listed.some(({ method, path }) => method === other.method && path === other.path),
			);
		ctx.answers = [];
		for (const [list, isListed] of [
			[listed, true],
			[[...OTHERS, ...wrongMethods], false],
		] as const) {
			for (const { method, path } of list) {
				const response = await request.fetch(path, { method });
				const json = (response.headers()['content-type'] ?? '').includes('application/json');
				ctx.answers.push({ method, path, status: response.status(), json, listed: isListed });
			}
		}
	},
);

Then('only the endpoints the UI calls answer', ({ ctx }) => {
	const listed = (ctx.answers ?? []).filter(({ listed }) => listed);
	expect(listed).not.toHaveLength(0);
	// A bare request may be refused (a generation endpoint needs a key), but by the
	// endpoint itself: anything but the 404 an unknown path gets.
	for (const answer of listed) {
		expect(answer.status, `${answer.method} ${answer.path}`).not.toBe(404);
		expect(answer.json, `${answer.method} ${answer.path}`).toBe(true);
	}
});

Then('every other path gets 404 as JSON', ({ ctx }) => {
	const others = (ctx.answers ?? []).filter(({ listed }) => !listed);
	expect(others).not.toHaveLength(0);
	expect(others.filter(({ status, json }) => status !== 404 || !json)).toEqual([]);
});
