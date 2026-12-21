import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then } from '../../bdd';
import { LibraryPage } from '../../library/pages/libraryPage';

/** The cap on the Library's comics: 118.75rem (REQ-330-1). */
const WIDE = 1900;

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

Then(
	"the side panel is at the window's left edge, and the comics are at most 1900 px wide",
	async ({ page }) => {
		const side = await boxOf(new LibraryPage(page).side);
		const main = await boxOf(page.getByRole('main'));
		expect(side.x).toBe(0);
		expect(main.x).toBe(side.x + side.width);
		expect(main.width).toBe(WIDE);
	},
);

Then('the comics fill the window beside the side panel', async ({ page }) => {
	const side = await boxOf(new LibraryPage(page).side);
	const main = await boxOf(page.getByRole('main'));
	expect(main.x).toBe(side.x + side.width);
	expect(main.x + main.width).toBe(page.viewportSize()?.width);
});

/** The Settings dialog's width: 45rem (REQ-330-2, #793). */
const FORM = 720;

Then('the Settings dialog is 45rem wide', async ({ page }) => {
	const dialog = page.getByRole('dialog', { name: m.settings() });
	expect((await boxOf(dialog)).width).toBe(FORM);
});
