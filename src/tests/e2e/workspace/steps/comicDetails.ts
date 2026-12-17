// Comic details and the image format (REQ-006, REQ-103-1, REQ-416-2, REQ-416-3).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageFormat } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { formatNamed, openComic, stored } from '../../panelImages';

/** A `comics_db` snapshot v1 saved before comics had an image format (src/tests/fixtures). */
const BEFORE_FORMATS = readFileSync(
	path.resolve(import.meta.dirname, '../../../fixtures/comics-db-v1.json'),
	'utf8',
);

/** Opens the comic's Comic details, from its workspace. */
async function openDetails(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	await workspace.openDetails();
	return workspace;
}

async function expectFormat(page: Page, ctx: Ctx, format: ImageFormat) {
	const workspace = await openDetails(page, ctx);
	await expect(workspace.formatRadio(format)).toHaveAttribute('aria-checked', 'true');
}

When(
	/^I make a comic from the article "([^"]*)" (?:without changing the image format|with the image format "([^"]*)")$/,
	async ({ page, ctx }, url: string, format: string | null) => {
		ctx.comicUrl = await createComic(
			page,
			format ? { source: url, format: formatNamed(format) } : { source: url },
		);
	},
);

Given(
	'my browser stores a comic saved before comics had an image format',
	async ({ page, ctx }) => {
		const { comics } = JSON.parse(BEFORE_FORMATS) as { comics: Comic[] };
		const [comic] = comics;
		expect(comic?.imageFormat).toBeUndefined();
		await page.addInitScript((raw) => {
			// Once per tab, so the app's own writes survive a reload.
			if (sessionStorage.getItem('seeded-v1')) {
				return;
			}
			sessionStorage.setItem('seeded-v1', '1');
			localStorage.setItem('comics_db', raw);
		}, BEFORE_FORMATS);
		ctx.comicUrl = `/comic/${comic?.id}`;
	},
);

When('I open it', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

Then('its Comic details show the image format {string}', async ({ page, ctx }, name: string) => {
	await expectFormat(page, ctx, formatNamed(name));
});

Then(
	/^its cover has (a portrait image and no landscape image|a portrait and a landscape image|a landscape image and no portrait one)$/,
	async ({ page, ctx }, cover: string) => {
		const image = (await stored(page, ctx)).cover;
		expect(Boolean(image?.portrait)).toBe(cover.startsWith('a portrait'));
		expect(Boolean(image?.landscape)).toBe(cover.includes('a landscape image'));
	},
);

Given('I set its image format to {string}', async ({ page, ctx }, name: string) => {
	await (await openComic(page, ctx)).setImageFormat(formatNamed(name));
});

When('I open its Comic details', async ({ page, ctx }) => {
	await openDetails(page, ctx);
});

Then(
	'it offers "Image format": {string}, {string} or {string}',
	async ({ page, ctx }, first: string, second: string, third: string) => {
		const workspace = await openComic(page, ctx);
		await expect(workspace.formatGroup.getByRole('radio')).toHaveText([first, second, third]);
	},
);

When(
	'I save {string} as its image format and reload the page',
	async ({ page, ctx }, name: string) => {
		const workspace = await openComic(page, ctx);
		if (!(await workspace.details.isVisible())) {
			await workspace.openDetails();
		}
		await workspace.chooseFormat(formatNamed(name));
		await gotoHydrated(page, page.url());
	},
);

Then('its image format is {string}', async ({ page, ctx }, name: string) => {
	const format = formatNamed(name);
	expect((await stored(page, ctx)).imageFormat).toBe(format);
	await expectFormat(page, ctx, format);
	await expect(page.getByRole('status').filter({ hasText: m.imageFormatNotSaved() })).toHaveCount(
		0,
	);
});
