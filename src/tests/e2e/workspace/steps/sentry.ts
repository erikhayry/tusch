// Unexpected AI failures reach Sentry with nothing private in them (REQ-185-3). These run
// against the second preview server, whose DSN points at scripts/sentry-stub.mjs.
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Then, When } from '../../bdd';
import { createComic, ARTICLE } from '../../createdComic';
import { activate, typeInto } from '../../keyboard';
import { openPanel } from '../../panelImages';
import { clearSentryEvents, serverEvents } from '../../sentryStub';
import { WorkspacePage } from '../pages/workspacePage';

/** Words that would be private in a real request: the user's own instructions. */
const SECRET = 'my private instructions about the lighthouse';
const KEY = 'sk-e2e-key';
const UPSTREAM = 'AI provider request failed (HTTP 500)';

/** Asks for the open panel's image with `instructions`, waits for it to fail, and closes the card. */
async function failImage(page: Page, instructions: string) {
	const workspace = new WorkspacePage(page);
	// A failure keeps the drawer open with its input, so a second try sends from it.
	if (await workspace.send.isVisible()) {
		await typeInto(page, workspace.instructions, instructions);
		await activate(page, workspace.send);
	} else {
		await workspace.startImage(instructions);
	}
	const failed = activityCard(page, 'panel', 'failed');
	await expect(failed).toBeVisible({ timeout: 15_000 });
	await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
	await expect(failed).toHaveCount(0);
}

/** The server's events once there are `count` of them, as one text to search. */
async function reported(request: APIRequestContext, count: number) {
	await expect.poll(async () => (await serverEvents(request)).length).toBe(count);
	return JSON.stringify(await serverEvents(request));
}

When(
	'a panel image fails with an unusable answer, then with an upstream error',
	async ({ page, request, ctx }) => {
		ctx.comicUrl = await createComic(page, { source: ARTICLE });
		await openPanel(page, ctx, 1);
		await clearSentryEvents(request);
		await failImage(page, `mock-error:no-image ${SECRET}`);
		await failImage(page, `mock-error:upstream ${SECRET}`);
		ctx.typed = await reported(request, 2);
	},
);

Then('Sentry gets each from the server with only the error message and kind', async ({ ctx }) => {
	const events = JSON.parse(ctx.typed!) as {
		exception?: { values?: { type?: string; value?: string }[] };
		request?: Record<string, unknown>;
		user?: unknown;
	}[];
	expect(events.map((event) => event.exception?.values?.at(-1)?.type)).toEqual([
		'ai_no_image',
		'provider_error',
	]);
	expect(events.at(-1)?.exception?.values?.at(-1)?.value).toBe(UPSTREAM);
	// Which endpoint failed, and nothing of what was sent to it.
	for (const event of events) {
		expect(Object.keys(event.request ?? {}).sort()).toEqual(['method', 'url']);
		expect(String(event.request?.url)).not.toContain('?');
		expect(event.user).toBeUndefined();
	}
});

Then('no prompt, AI output or API key', async ({ ctx }) => {
	expect(ctx.typed).not.toContain(SECRET);
	expect(ctx.typed).not.toContain('lighthouse');
	expect(ctx.typed).not.toContain(KEY);
	expect(ctx.typed).not.toMatch(/sk-[A-Za-z0-9]/);
});

Then(
	'a rejected key, a missing permission, a rate limit or invalid input sends nothing',
	async ({ page, request }) => {
		await clearSentryEvents(request);
		for (const marker of ['mock-error:auth', 'mock-error:permission', 'mock-error:rate-limit']) {
			await failImage(page, marker);
		}
		const invalid = await request.post('/api/comics', {
			data: { style: 'anime' },
			headers: { 'content-type': 'application/json' },
		});
		expect(invalid.status()).toBe(401);
		const unreadable = await request.post('/api/generate/comic', {
			data: { story: 'too short', style: 'anime' },
			headers: {
				authorization: `Bearer ${KEY}`,
				'x-openai-text-model': 'text-model',
				'x-openai-image-model': 'image-model',
			},
		});
		expect(unreadable.status()).toBe(400);
		// Reports arrive in the order they were sent: once this one is in, one for any
		// failure above would be there too. Not another upstream failure: Sentry drops an
		// event identical to the one before it.
		await failImage(page, 'mock-error:no-image');
		const sent = await reported(request, 1);
		expect(sent).toContain('ai_no_image');
		expect(sent).not.toMatch(/provider_auth|rate_limited|invalid_input|provider_permission/);
	},
);
