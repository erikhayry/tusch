// A long title in New episode's list of comics (#1094).

import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { STORY } from '../../steps/comics';
import { storedComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { ComposerPage } from '../pages/composerPage';

const PHONE = { width: 320, height: 720 };

Given(
	'my library has {string} and a comic whose title is one word of {int} letters',
	async ({ page, ctx }, title: string, letters: number) => {
		const long = 'W'.repeat(letters);
		ctx.titles = [title, long];
		for (const each of ctx.titles) {
			await createComic(page, { source: STORY });
			await new WorkspacePage(page).rename(each);
			await expect
				.poll(async () => (await storedComics(page)).map(({ title }) => title))
				.toContain(each);
		}
	},
);

When(
	'I open New comic on "New episode" on a 320 px wide screen and open "Characters from"',
	async ({ page }) => {
		await page.setViewportSize(PHONE);
		await gotoHydrated(page, '/new?mode=episode');
		const picker = new ComposerPage(page).dialog.getByRole('combobox', {
			name: m.charactersFrom(),
		});
		await tabTo(page, picker);
		await activate(page, picker);
		await expect(page.getByRole('option')).toHaveCount(2);
	},
);

/** A box's left and right edges. */
const edges = (locator: Locator) =>
	locator.evaluate((el) => {
		const { left, right } = el.getBoundingClientRect();
		return { left, right };
	});

Then('the whole list is inside the screen', async ({ page }) => {
	const list = page.getByRole('listbox');
	await expect(list).toBeVisible();
	const { left, right } = await edges(list);
	expect(left).toBeGreaterThanOrEqual(0);
	expect(right).toBeLessThanOrEqual(PHONE.width);
});

Then('both titles are shown whole, the long one on more than one line', async ({ page, ctx }) => {
	const [short = '', long = ''] = ctx.titles ?? [];
	const options = page.getByRole('option');
	for (const title of [short, long]) {
		const option = options.filter({ hasText: title });
		await expect(option).toHaveCount(1);
		const { left, right } = await edges(option);
		expect(left).toBeGreaterThanOrEqual(0);
		expect(right).toBeLessThanOrEqual(PHONE.width);
		// Nothing of the title is cut off inside the option.
		expect(await option.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	}
	const heights = async (title: string) =>
		(await options.filter({ hasText: title }).boundingBox())?.height ?? 0;
	expect(await heights(long)).toBeGreaterThan(await heights(short));
});
