import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';

/**
 * Pairs of neighbours inside `root` (and inside each form, flex row and field in it) that are
 * closer than `min` px. A figure is one block: its caption belongs to its image. Neighbours are
 * an element's visible children in DOM order; the space
 * between two is the larger of their vertical and horizontal distance, so it works for
 * stacked columns and wrapping rows alike.
 */
async function touching(root: Locator, min: number) {
	return root.evaluate((element, minGap) => {
		const visible = (el: Element) => {
			const box = el.getBoundingClientRect();
			return (
				!(el instanceof HTMLInputElement && el.type === 'hidden') &&
				box.width > 0 &&
				box.height > 0 &&
				getComputedStyle(el).display !== 'contents'
			);
		};
		const containers = [
			element,
			...element.querySelectorAll('form, [class*="flex-wrap"], [data-slot="field"]'),
		];
		const problems: string[] = [];
		for (const container of containers) {
			const children = [...container.children].filter(visible);
			for (let index = 1; index < children.length; index++) {
				const a = children[index - 1].getBoundingClientRect();
				const b = children[index].getBoundingClientRect();
				const space = Math.max(b.top - a.bottom, b.left - a.right, a.left - b.right);
				if (space < minGap) {
					problems.push(
						`${children[index - 1].outerHTML.slice(0, 60)} → ${children[index].outerHTML.slice(0, 60)}: ${Math.round(space)}px`,
					);
				}
			}
		}
		return problems;
	}, min);
}

const card = (root: Locator | import('@playwright/test').Page, name: string) =>
	root.getByRole('heading', { name, level: 2, exact: true }).locator('xpath=..');

When(/^I look at its comic page at (\d+) px$/, async ({ page, ctx }, width: string) => {
	await page.setViewportSize({ width: Number(width), height: 900 });
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	// Fixed-size images: wait until they have loaded, or the boxes measure before layout settles.
	await page.waitForLoadState('networkidle');
});

Then("the title, its count line and the Edit title button don't touch", async ({ page }) => {
	const titleBlock = page.getByRole('heading', { level: 1 }).locator('xpath=..');
	await expect(titleBlock.getByRole('button', { name: m.editTitle() })).toBeVisible();
	expect(await touching(titleBlock, 4)).toEqual([]);
});

Then('nothing in the Cover and Comic settings cards touches the next thing', async ({ page }) => {
	for (const name of [m.cover(), m.comicSettings()]) {
		const section = card(page, name);
		await expect(section).toBeVisible();
		expect(await touching(section, 8), name).toEqual([]);
	}
});

Then(
	"nothing in the image card of its first panel's page touches the next thing",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0].id}`);
		await page.waitForLoadState('networkidle');
		const section = page
			.getByRole('heading', { name: m.generateImage(), exact: true })
			.locator('xpath=..');
		await expect(section).toBeVisible();
		expect(await touching(section, 8)).toEqual([]);
	},
);
