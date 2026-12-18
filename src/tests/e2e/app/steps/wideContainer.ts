import { expect, type Locator } from '@playwright/test';
import { Then } from '../../bdd';
import { HeaderPage } from '../pages/headerPage';

/** The cap on the main content and the header bar: 118.75rem (REQ-330-1). */
const WIDE = 1900;

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

Then(
	'the main content is 1900 px wide and centred, and the header bar has the same edges',
	async ({ page }) => {
		const width = page.viewportSize()?.width ?? 0;
		const main = await boxOf(page.getByRole('main'));
		const bar = await boxOf(new HeaderPage(page).bar);
		expect(main.width).toBe(WIDE);
		expect(main.x).toBe((width - WIDE) / 2);
		expect(bar.x).toBe(main.x);
		expect(bar.width).toBe(main.width);
	},
);

Then('the main content fills the window', async ({ page }) => {
	expect((await boxOf(page.getByRole('main'))).width).toBe(page.viewportSize()?.width);
});

/** The Settings form's cap: 45rem (REQ-330-2). */
const FORM = 720;

Then('the settings form is 45rem wide', async ({ page }) => {
	const form = page.getByRole('main').locator(':scope > *').first();
	expect((await boxOf(form)).width).toBe(FORM);
});
