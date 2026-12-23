// Steps for the comic strip to read while a comic is written (REQ-823).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../bdd';
import { ComposerPage } from '../composer/pages/composerPage';
import { activate } from '../keyboard';
import { WorkspacePage } from '../workspace/pages/workspacePage';
import { card, startComic } from '../startedRequest';

// REQ-823: a comic strip to read while the comic is written.

/** The strip's panels, by their bundled drawings: decoration, so they have no role or name. */
const stripPanels = (page: Page) => page.getByRole('dialog').locator('img[src^="/strip/"]');

async function expectCaptions(page: Page, captions: ReadonlyArray<string>) {
	await expect(stripPanels(page)).toHaveCount(4);
	for (const caption of captions) {
		await expect(page.getByRole('dialog').getByText(caption, { exact: true })).toBeAttached();
	}
}

/** Each panel's opacity and animation, in reading order. */
const stripMotion = (page: Page) =>
	stripPanels(page).evaluateAll((pictures) =>
		pictures.map((picture) => {
			const style = getComputedStyle(picture.parentElement ?? picture);
			return {
				opacity: Number(style.opacity),
				animated: style.animationName !== 'none',
				endless: style.animationIterationCount === 'infinite',
			};
		}),
	);

Then(
	'a strip of four panels shows where the comic styles were, captioned {string}, {string}, {string} and {string}',
	async ({ page }, first: string, second: string, third: string, fourth: string) => {
		const composer = new ComposerPage(page);
		await expectCaptions(page, [first, second, third, fourth]);
		await expect(stripPanels(page).first()).toBeVisible();
		await expect(composer.styleGroup).toHaveCount(0);
	},
);

Then('a screen reader finds nothing in the strip', async ({ page }) => {
	const hidden = await stripPanels(page).evaluateAll((pictures) =>
		pictures.map(
			(picture) =>
				picture.closest('[aria-hidden="true"]') !== null && picture.getAttribute('alt') === '',
		),
	);
	expect(hidden).toEqual([true, true, true, true]);
});

Then(
	'the first panel is there from the start, and the other three appear after it in turn, over and over',
	async ({ page }) => {
		const [first, ...rest] = await stripMotion(page);
		expect(first).toMatchObject({ opacity: 1, animated: false });
		expect(rest.map(({ animated, endless }) => animated && endless)).toEqual([true, true, true]);
		// Four seconds a panel: just after the start only the first one shows.
		expect(rest.map(({ opacity }) => opacity)).toEqual([0, 0, 0]);
	},
);

Then('all four panels show from the start, and nothing in the strip moves', async ({ page }) => {
	expect(await stripMotion(page)).toEqual(
		Array.from({ length: 4 }, () => ({ opacity: 1, animated: false, endless: false })),
	);
});

When('the comic is ready', async ({ ctx }) => {
	ctx.requests?.finish();
});

Then('the new comic opens, with no strip', async ({ page }) => {
	await expect(new WorkspacePage(page).title).toBeVisible({ timeout: 30_000 });
	await expect(page.locator('img[src^="/strip/"]')).toHaveCount(0);
});

When(
	/^I start making a comic from the article "([^"]*)" and it (fails|is cancelled)$/,
	async ({ page, ctx }, url: string, end: string) => {
		await startComic(page, ctx, url, { hold: true, failOnFinish: end === 'fails' });
		await expect(stripPanels(page)).toHaveCount(4);
		if (end === 'fails') {
			ctx.requests?.finish();
			await expect(card(page, ctx, 'failed')).toBeVisible();
		} else {
			await activate(
				page,
				card(page, ctx, 'running').getByRole('button', { name: m.cancelGeneration() }),
			);
		}
	},
);

Then(
	'the strip is gone and the comic styles are back, with {string} still chosen',
	async ({ page }, style: string) => {
		const composer = new ComposerPage(page);
		await expect(stripPanels(page)).toHaveCount(0);
		await expect(composer.styleGroup.getByRole('radio', { name: style })).toBeChecked();
	},
);

When(
	'I start making a comic from the article {string} with the app in Swedish',
	async ({ page, ctx }, url: string) => {
		await startComic(page, ctx, url, { hold: true }, 'sv-se');
	},
);

Then(
	"the strip's captions are {string}, {string}, {string} and {string}",
	async ({ page }, first: string, second: string, third: string, fourth: string) => {
		const composer = new ComposerPage(page, 'sv-se');
		await expect(composer.dialog).toBeVisible();
		await expectCaptions(page, [first, second, third, fourth]);
	},
);

When(
	'I start making a comic from the article {string} on a 320 px wide phone',
	async ({ page, ctx }, url: string) => {
		await page.setViewportSize({ width: 320, height: 720 });
		await startComic(page, ctx, url, { hold: true });
	},
);

Then(
	"the strip shows two panels per row, and the page doesn't scroll sideways",
	async ({ page }) => {
		const boxes = await stripPanels(page).evaluateAll((pictures) =>
			pictures.map((picture) => picture.getBoundingClientRect().top),
		);
		expect(boxes[0]).toBe(boxes[1]);
		expect(boxes[2]).toBe(boxes[3]);
		expect(boxes[2]).toBeGreaterThan(boxes[0]!);
		const right = await stripPanels(page).evaluateAll((pictures) =>
			Math.max(...pictures.map((picture) => picture.getBoundingClientRect().right)),
		);
		expect(right).toBeLessThanOrEqual(320);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			),
		).toBe(true);
	},
);
