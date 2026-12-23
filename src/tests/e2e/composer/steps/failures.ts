// When the AI fails while making a comic or a panel image (REQ-009, REQ-185-2, REQ-373-1).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Then, When } from '../../bdd';
import type { Ctx } from '../../bdd';
import { createComic, setUpAi, submitComic } from '../../createdComic';
import { activate } from '../../keyboard';
import { startImage, stored } from '../../panelImages';
import { control } from '../../requests';
import { STORY } from '../../steps/comics';
import { storedComics } from '../../storage';
import { VIEWS } from '../../views';
import type { ComicFields } from '../pages/composerPage';

/** The mock's markers for each failure, by the words the scenarios use (testing.md). */
const FAILURES: Record<string, string> = {
	'a rejected key': 'mock-error:auth',
	'a rate limit': 'mock-error:rate-limit',
	'an upstream error': 'mock-error:upstream',
};

/** The failed card of the request the scenario made: a comic, unless it said otherwise. */
const failedCard = (page: Page, ctx: Ctx = {}) => activityCard(page, ctx.card ?? 'comic', 'failed');

/** Makes a comic that fails, and waits for the failed card. */
export async function failComic(page: Page, ctx: Ctx, fields: ComicFields) {
	await setUpAi(page);
	ctx.requests = await control(page, 'comic');
	ctx.card = 'comic';
	await submitComic(page, fields);
	await expect(failedCard(page)).toBeVisible({ timeout: 30_000 });
}

/** The card's alert as one line, as a screen reader reads it. */
const alertLine = async (page: Page, ctx?: Ctx) =>
	(await failedCard(page, ctx).getByRole('alert').innerText()).replace(/\s+/g, ' ');

/** "Show details" starts closed, and opens on the server's own words. */
async function expectDetails(page: Page, ctx?: Ctx) {
	const details = failedCard(page, ctx).getByRole('button', { name: m.showDetails() });
	await expect(details).toHaveAttribute('aria-expanded', 'false');
	await activate(page, details);
	await expect(details).toHaveAttribute('aria-expanded', 'true');
	await expect(failedCard(page, ctx).locator('pre')).not.toHaveText('');
}

const expectOnComposer = (page: Page) =>
	expect(page).toHaveURL((url) => url.pathname === VIEWS.composer);

// REQ-009

When(
	/^making a comic from a story fails with (a rejected key|a rate limit|an upstream error)$/,
	async ({ page, ctx }, failure: string) => {
		await failComic(page, ctx, { source: `${STORY} ${FAILURES[failure]}` });
	},
);

Then(
	/^the activity card says "([^"]*)", never raw JSON or "Internal Error"$/,
	async ({ page }, message: string) => {
		expect(await alertLine(page)).toContain(message);
		// The screen and New comic over it (#789).
		const shown = await page.locator('body').innerText();
		expect(shown).not.toMatch(/[{}]|"code"|Internal Error/);
	},
);

Then(`the server's own words are behind "Show details"`, async ({ page }) => {
	await expectDetails(page);
});

Then('I stay on the "Create New Comic" page', async ({ page }) => {
	await expectOnComposer(page);
});

// REQ-185-2

When(
	/^the AI answers (making a comic|a panel image) with something the app can't use$/,
	async ({ page, ctx }, request: string) => {
		if (request === 'making a comic') {
			await failComic(page, ctx, { source: `${STORY} mock-error:invalid-text` });
			return;
		}
		ctx.comicUrl = await createComic(page);
		await startImage(page, ctx, {}, 1, 'mock-error:no-image');
		await expect(failedCard(page, ctx)).toBeVisible({ timeout: 30_000 });
	},
);

Then(
	'I see {string} and a collapsed "Show details" with the technical message',
	async ({ page, ctx }, message: string) => {
		expect(await alertLine(page, ctx)).toContain(message);
		await expectDetails(page, ctx);
	},
);

Then('I stay where I was and nothing is saved', async ({ page, ctx }) => {
	if (ctx.card === 'panel') {
		await expect(page).toHaveURL(/\/panel\//);
		expect((await stored(page, ctx)).panels[0]).toEqual(ctx.panelBefore);
		return;
	}
	await expectOnComposer(page);
	expect(await storedComics(page)).toHaveLength(0);
});

When('I submit again', async ({ page, ctx }) => {
	// Held, so the step after sees the new request running rather than its answer.
	ctx.requests = await control(page, ctx.card === 'panel' ? 'panelImage' : 'comic', { hold: true });
	await activate(
		page,
		failedCard(page, ctx).getByRole('button', { name: m.tryAgain(), exact: true }),
	);
});

Then('the AI error is gone', async ({ page, ctx }) => {
	await expect(activityCard(page, ctx.card ?? 'comic', 'running')).toBeVisible();
	await expect(failedCard(page, ctx)).toHaveCount(0);
	await expect(page.getByRole('main').or(page.getByRole('dialog')).getByRole('alert')).toHaveCount(
		0,
	);
});

// REQ-762-2 (changes REQ-373-1)

When(
	'the AI answers making a comic from the article {string} with no panels',
	async ({ page, ctx }, url: string) => {
		await failComic(page, ctx, { source: url, instructions: 'mock-error:no-panels' });
	},
);

Then(
	'I see {string} and {string} on the "Create New Comic" page',
	async ({ page }, reason: string, next: string) => {
		const line = await alertLine(page);
		expect(line).toContain(reason);
		expect(line).toContain(next);
		await expectOnComposer(page);
	},
);

Then('no comic or cover is made', async ({ page }) => {
	expect(await storedComics(page)).toHaveLength(0);
	const files = await page.evaluate(async () => {
		const names: string[] = [];
		for await (const name of (await navigator.storage.getDirectory()).keys()) {
			names.push(name);
		}
		return names;
	});
	expect(files).toHaveLength(0);
});

Then(
	'the generation API answers the same request with the same failure',
	async ({ request, ctx }) => {
		const body = ctx.requests?.bodies[0] ?? '{}';
		const answer = await request.post('/api/generate/comic', {
			data: JSON.parse(body),
			headers: {
				authorization: 'Bearer sk-test-generation-api-key',
				'x-openai-text-model': 'text-model',
				'x-openai-image-model': 'image-model',
			},
		});
		expect(answer.status()).toBe(502);
		expect((await answer.json()).code).toBe('ai_no_panels');
	},
);
