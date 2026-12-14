import { expect, test } from '@playwright/test';
const ORIGIN = 'http://localhost:4173';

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
