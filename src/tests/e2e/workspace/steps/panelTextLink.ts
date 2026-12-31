// A caption that is one long word, in a panel's settings (REQ-1107-1).
import { expect, type Page } from '@playwright/test';
import { Given, Then, When, type Ctx } from '../../bdd';
import { ARTICLE, createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { WorkspacePage } from '../pages/workspacePage';
import { PanelTextPart } from './panelText';

const LINK = `https://example.com/${'longpathwithoutbreaks'.repeat(5)}`.slice(0, 100);

Given(
	'I am editing a panel on a {int} px wide screen',
	async ({ page, ctx }: { page: Page; ctx: Ctx }, width: number) => {
		ctx.comicUrl = await createComic(page, { source: ARTICLE });
		await page.setViewportSize({ width, height: 900 });
		await gotoHydrated(page, ctx.comicUrl);
		await new WorkspacePage(page).openPanel(1);
	},
);

When('I add a caption that is a link of 100 characters', async ({ page }) => {
	expect(LINK).toHaveLength(100);
	await new PanelTextPart(page).add(LINK);
});

Then("I see the whole link in the panel's settings, on more than one line", async ({ page }) => {
	const item = new PanelTextPart(page).list('caption').getByRole('listitem').last();
	await expect(item).toContainText(LINK);
	const lines = await item.evaluate((el) => {
		const { lineHeight, fontSize } = getComputedStyle(el);
		const line = Number.parseFloat(lineHeight) || Number.parseFloat(fontSize) * 1.2;
		return el.getBoundingClientRect().height / line;
	});
	expect(lines).toBeGreaterThan(1.5);
});

Then("the panel's settings don't scroll sideways", async ({ page }) => {
	const field = new PanelTextPart(page).newCaption;
	await expect(field).toBeVisible();
	// The sheet's or side panel's own scroll box, and every box between it and the field.
	const wide = await field.evaluate((el) => {
		const found: string[] = [];
		for (let box = el.parentElement; box; box = box.parentElement) {
			if (box.scrollWidth > box.clientWidth + 1) {
				found.push(`${box.tagName} ${box.scrollWidth} px of ${box.clientWidth}`);
			}
			if (box.getAttribute('role') === 'region' || box.getAttribute('role') === 'dialog') {
				break;
			}
		}
		return found;
	});
	expect(wide).toEqual([]);
});
