import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { openWide } from '../../workspace/canvas';
import { UPRIGHT } from '../../safeArea';
import { VIEWS } from '../../views';
import { LibraryPage } from '../../library/pages/libraryPage';

// The Library's side panel is a bar at the top on a phone (#787).
Then(
	'the bar with {string} stays at the top, its colour fills the screen behind the notch',
	async ({ page }, wordmark: string) => {
		const side = new LibraryPage(page).side;
		await expect(side.getByText(wordmark, { exact: true })).toBeInViewport();
		const header = await side.evaluate((el) => {
			const box = el.getBoundingClientRect();
			return { top: box.top, height: box.height, background: getComputedStyle(el).backgroundColor };
		});
		expect(header.top).toBeCloseTo(0, 0);
		expect(header.height).toBeGreaterThan(UPRIGHT.insets.top);
		expect(header.background).not.toBe('rgba(0, 0, 0, 0)');
	},
);

Then('no page text shows above it', async ({ page }) => {
	// Every point of the notch area, scanned across the width, belongs to the bar.
	const strangers = await page.evaluate((notch) => {
		const found: string[] = [];
		for (let y = 1; y < notch; y += 6) {
			for (let x = 1; x < window.innerWidth; x += 40) {
				const hit = document.elementFromPoint(x, y);
				if (!hit?.closest('header')) {
					found.push(`${hit?.tagName ?? 'nothing'} at ${x},${y}`);
				}
			}
		}
		return found;
	}, UPRIGHT.insets.top);
	expect(strangers).toEqual([]);
});

// REQ-294-6: a phone zooms into a text field smaller than 16 px.

Then('every text field on it is at least 16 px', async ({ page }) => {
	// A key field is a password input, which has no textbox role: every field, by its tag. A
	// view drawn as a dialog over another has its fields in the dialog (#793).
	const dialog = page.getByRole('dialog');
	const root = (await dialog.count()) > 0 ? dialog : page.getByRole('main');
	const fields = root.locator('input:not([type="hidden"]), textarea');
	const sizes = await fields.evaluateAll((elements) =>
		elements.map((element) => parseFloat(getComputedStyle(element).fontSize)),
	);
	expect(sizes.length).toBeGreaterThan(0);
	for (const size of sizes) {
		expect(size).toBeGreaterThanOrEqual(16);
	}
});

// REQ-468-3 and REQ-539-1, on a comic's page, the longest page with the most controls.

When("I open the comic's page on a wide screen", async ({ page, ctx }) => {
	// The workspace loads lazily: wait for its canvas, or the check below may count nothing.
	await openWide(page, ctx.comicUrl!);
});

Then(
	'every button, button-styled link and button-like trigger on it shows a pointer cursor',
	async ({ page }) => {
		const controls = await page.evaluate(() =>
			[
				...document.querySelectorAll<HTMLElement>(
					'button:not(:disabled), [role="button"], [role="tab"], a[href]',
				),
			]
				// Disabled controls keep the default cursor (REQ-468-4).
				.filter((el) => el.checkVisibility() && !el.matches('[aria-disabled="true"]'))
				.map((el) => ({ control: el.outerHTML.slice(0, 80), cursor: getComputedStyle(el).cursor })),
		);
		// A comic page has buttons, tabs and links styled as buttons, or the check proves nothing.
		expect(controls.length).toBeGreaterThan(5);
		expect(controls.filter(({ cursor }) => cursor !== 'pointer')).toEqual([]);
	},
);

Then(
	'the side panel shows {string} and {string}, each with an icon a screen reader skips',
	async ({ page }, first: string, second: string) => {
		expect([first, second]).toEqual([m.importComic(), m.settings()]);
		const side = new LibraryPage(page).side;
		for (const item of [
			side.getByRole('button', { name: first, exact: true }),
			side.getByRole('link', { name: second, exact: true }),
		]) {
			await expect(item).toBeVisible();
			await expect(item.locator('svg[aria-hidden="true"]')).toHaveCount(1);
		}
	},
);

async function scrollToBottom(page: Page) {
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

When('I open my library and scroll down', async ({ page }) => {
	// An empty library is short; a low screen makes it scroll, the way a full one does.
	await page.setViewportSize({ width: UPRIGHT.viewport.width, height: 240 });
	await gotoHydrated(page, VIEWS.library);
	await scrollToBottom(page);
});
