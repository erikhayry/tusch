// Page edit mode on a phone (REQ-721), until row 19.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import {
	canvasPanel as panelOn,
	chooseLayout,
	openPageMode,
	pickOnCanvas,
} from '../../pageLayouts';

// Delete page and the narrow layout (#721).
const PHONE = { width: 320, height: 700 };
// Page mode's one complementary region: its inspector, named by whatever it shows.
const inspectorOf = (page: Page) => page.getByRole('complementary');

When('I open page {int} in page edit mode on a phone', async ({ page, ctx }, number: number) => {
	await page.setViewportSize(PHONE);
	await openPageMode(page, ctx, number);
});

Then(
	'it says {string} between {string} and {string}',
	async ({ page }, at: string, previous: string, next: string) => {
		const strip = page.getByRole('navigation', { name: m.pageStrip() });
		const [before, middle, after] = await Promise.all(
			[
				strip.getByRole('link', { name: previous, exact: true }),
				strip.getByText(at, { exact: true }),
				strip.getByRole('link', { name: next, exact: true }),
			].map(async (part) => {
				await expect(part).toBeVisible();
				return (await part.boundingBox())!.x;
			}),
		);
		expect(before).toBeLessThan(middle!);
		expect(middle).toBeLessThan(after!);
		// The full strip is for wider screens.
		await expect(strip.getByRole('list')).toBeHidden();
	},
);

Then(
	'page {int} is open in page edit mode, with no {string}',
	async ({ page }, number: number, name: string) => {
		await expect(
			page.getByRole('heading', { level: 1, name: m.pageNumber({ number }), exact: true }),
		).toBeVisible();
		await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
	},
);

When(
	'I open page 1 in page edit mode on a phone and pick panel 1 on the canvas',
	async ({ page, ctx }) => {
		await page.setViewportSize(PHONE);
		await openPageMode(page, ctx, 1);
		await pickOnCanvas(page, 1);
	},
);

Then('the inspector is a sheet along the bottom of the screen', async ({ page }) => {
	const sheet = inspectorOf(page);
	await expect(sheet).toBeVisible();
	await expect(sheet).toHaveCSS('position', 'fixed');
	const box = (await sheet.boundingBox())!;
	expect(Math.round(box.y + box.height)).toBe(PHONE.height);
	expect(Math.round(box.width)).toBe(PHONE.width);
});

When('I close the inspector sheet', async ({ page }) => {
	await activate(page, inspectorOf(page).getByRole('button', { name: m.close(), exact: true }));
});

Then('focus is back on panel 1 on the canvas', async ({ page }) => {
	await expect(panelOn(page, 1)).toBeFocused();
	await expect(panelOn(page, 1)).toHaveAttribute('aria-pressed', 'false');
	await expect(inspectorOf(page)).not.toHaveCSS('position', 'fixed');
});

// REQ-869-1: page mode's grid stays within a 320 px phone, whatever its captions hold.

When(
	'I open page {int} in page edit mode on a {int} px wide phone and choose {string} with "Preview as" {string}',
	async ({ page, ctx }, number: number, width: number, layout: string, preview: string) => {
		ctx.widths = [width];
		await page.setViewportSize({ width, height: PHONE.height });
		await openPageMode(page, ctx, number);
		await chooseLayout(
			page,
			preview,
			page.getByRole('group', { name: m.previewAs(), exact: true }),
		);
		await chooseLayout(page, layout);
	},
);
