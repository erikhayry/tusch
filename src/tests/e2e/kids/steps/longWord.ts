// A long word to the AI under a kids picture must not widen the page (#1093).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, typeInto } from '../../keyboard';
import { KIDS_COMIC, kidsComicAddress, startKidsComic } from '../../kidsComic';
import { KidsPanelPage } from '../pages/kidsPanelPage';

const LONG_WORD = 'a'.repeat(140);

Given('I started a kids comic and drew its cover', async ({ page, ctx }) => {
	ctx.comicUrl = await startKidsComic(page, KIDS_COMIC);
	await gotoHydrated(page, kidsComicAddress(ctx.comicUrl));
	await activate(
		page,
		page.getByRole('main').getByRole('button', { name: m.kidsDrawCover(), exact: true }),
	);
	await expect(new KidsPanelPage(page).talk).toBeVisible();
});

Given('I started a kids comic and drew its panel {int}', async ({ page, ctx }, panel: number) => {
	expect(panel).toBe(1);
	const kids = new KidsPanelPage(page);
	ctx.comicUrl = await startKidsComic(page, KIDS_COMIC);
	await typeInto(page, kids.scene, 'The cat climbs the tall tree to save the kite');
	await activate(page, kids.castToggle('Cat'));
	await expect(kids.castToggle('Cat')).toHaveAttribute('aria-pressed', 'true');
	await activate(page, kids.draw);
	await expect(kids.talk).toBeVisible();
});

When(
	'I ask the AI for a word of 140 letters on a {int} px wide screen',
	async ({ page }, width: number) => {
		const kids = new KidsPanelPage(page);
		await page.setViewportSize({ width, height: 800 });
		await typeInto(page, kids.talk, LONG_WORD);
		await activate(page, kids.redraw);
		await expect(kids.keepNew).toBeVisible();
	},
);

Then('the page shows the whole word, on more than one line', async ({ page }) => {
	const asked = page
		.getByRole('main')
		.getByText(m.kidsLastAsked({ text: LONG_WORD }), { exact: true });
	await expect(asked).toBeVisible();
	const { inside, lines } = await asked.evaluate((element) => {
		const lineHeight = parseFloat(getComputedStyle(element).lineHeight) || 16;
		return {
			inside: element.scrollWidth <= element.clientWidth,
			lines: Math.round(element.getBoundingClientRect().height / lineHeight),
		};
	});
	expect(inside).toBe(true);
	expect(lines).toBeGreaterThan(1);
});

Then("both pictures fit the screen, and the page doesn't scroll sideways", async ({ page }) => {
	const kids = new KidsPanelPage(page);
	await expect(kids.pictures).toHaveCount(2);
	const width = page.viewportSize()?.width ?? 0;
	for (const index of [0, 1]) {
		const box = await kids.pictures.nth(index).boundingBox();
		expect(box).not.toBeNull();
		expect(box!.x).toBeGreaterThanOrEqual(0);
		expect(box!.x + box!.width).toBeLessThanOrEqual(width);
	}
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
