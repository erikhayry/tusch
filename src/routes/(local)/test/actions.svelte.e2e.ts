import { expect, test, type APIRequestContext } from '@playwright/test';
const ORIGIN = 'http://localhost:4173';
// The server never reads the comics (they live in the browser), so any ids address the routes.
const COMIC_ID = '00000000-0000-4000-8000-0000000000c0';
const PANEL_ID = '00000000-0000-4000-8000-0000000000a0';

/** POST a form action the way `use:enhance` does and return SvelteKit's result. */
async function postAction(request: APIRequestContext, path: string, action: string) {
	const response = await request.post(`${path}?/${action}`, {
		headers: { origin: ORIGIN, 'x-sveltekit-action': 'true', accept: 'application/json' },
		form: { probe: '1' },
	});
	return (await response.json()) as { type: string; error?: { message: string } };
}

const ROUTES = [
	{ path: '/', exposed: ['client', 'byok', 'config'], hidden: ['create-comic'] },
	{ path: '/comic/create', exposed: ['create-comic'], hidden: ['client', 'create-panel'] },
	{
		path: `/comic/${COMIC_ID}`,
		exposed: ['create-cover-image', 'fix-character-crop', 'create-panel', 'client'],
		hidden: ['create-panel-image', 'config'],
	},
	{
		path: `/comic/${COMIC_ID}/${PANEL_ID}`,
		exposed: ['create-panel', 'create-panel-image', 'client'],
		hidden: ['create-comic', 'create-cover-image', 'fix-character-crop'],
	},
	{
		path: `/comic/${COMIC_ID}/view`,
		exposed: [],
		hidden: ['client', 'create-panel', 'create-cover-image', 'fix-character-crop'],
	},
	{
		path: '/settings',
		exposed: ['byok', 'config'],
		hidden: ['client', 'create-comic', 'fix-character-crop'],
	},
];

test.describe('route action maps', { tag: '@REQ-033' }, () => {
	for (const { path, exposed, hidden } of ROUTES) {
		test(`${path} exposes only its own actions`, async ({ request }) => {
			for (const action of exposed) {
				const result = await postAction(request, path, action);
				expect(result.error?.message, `${path} should handle ?/${action}`).not.toBe('Not Found');
			}
			// A page without a +page.server.ts has no actions, so SvelteKit answers POST with 405.
			const rejection = exposed.length === 0 ? 'Method Not Allowed' : 'Not Found';
			for (const action of hidden) {
				const result = await postAction(request, path, action);
				expect(result, `${path} must not expose ?/${action}`).toMatchObject({
					type: 'error',
					error: { message: rejection },
				});
			}
		});
	}
});

test(
	'a direct create-comic POST with a too-short trimmed custom style creates no comic',
	{ tag: '@REQ-97-2' },
	async ({ request }) => {
		const response = await request.post('/comic/create?/create-comic', {
			headers: { origin: ORIGIN, 'x-sveltekit-action': 'true', accept: 'application/json' },
			form: {
				story: 'A lighthouse keeper discovers that the fog carries messages from the sea.',
				style: 'custom',
				customStyle: '123456789   ',
				panelCount: '5',
			},
		});
		const result = (await response.json()) as { type: string; data?: string };
		expect(result.type).toBe('failure');
		expect(result.data ?? '').not.toContain('"comic"');
	},
);
