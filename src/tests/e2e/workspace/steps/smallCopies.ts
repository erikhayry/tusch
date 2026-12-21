// The canvas draws blurred small copies of the images far from the view (#902).
import { expect, type Locator, type Page } from '@playwright/test';
import { Then } from '../../bdd';
import { expectFullyLoaded, smallCopies } from '../../smallCopies';
import { canvas } from '../canvas';

/** What "I choose panel n in the Pages list" saw of that page's images (see steps/canvas.ts). */
type Log = { sawCopy: boolean; animated: boolean };

const log = (page: Page) =>
	page.evaluate(() => (window as unknown as { smallCopyLog: Log }).smallCopyLog);

/** Page 100's frame on the canvas, which the scenarios choose last. */
const lastPage = (page: Page) => canvas(page).locator('[data-page="100"]');

/** The images a screen reader reaches in a frame: not hidden, as the full image isn't. */
const heard = (frame: Locator) => frame.getByRole('img').count();

Then(
	"the pages far from the view show blurred small copies of their images, at the images' size",
	async ({ page }) => {
		await expect(smallCopies(lastPage(page)).first()).toBeAttached();
		const shown = await canvas(page).evaluate((box) =>
			[...box.querySelectorAll('[data-page]')]
				.filter((frame) => Number(frame.getAttribute('data-page')) > 50)
				.flatMap((frame) => [...frame.querySelectorAll('img')])
				.map((img) => ({
					small: img.hasAttribute('data-small'),
					blurred: getComputedStyle(img).filter.includes('blur'),
				})),
		);
		expect(shown.length).toBeGreaterThan(0);
		for (const image of shown) {
			expect(image.small).toBe(true);
			expect(image.blurred).toBe(true);
		}
	},
);

Then(
	"a screen reader hears each image's description once, as for the full image",
	async ({ page, ctx }) => {
		const frame = lastPage(page);
		// The canvas draws pictures with no alt (the panel's link names it), so the full image is
		// heard as nothing too: the count here is compared with the full image's below.
		ctx.heard = await heard(frame);
		// Each copy has its alt or is hidden, never both it and a second image.
		for (const copy of await smallCopies(frame).all()) {
			const hidden = (await copy.getAttribute('aria-hidden')) === 'true';
			const alt = (await copy.getAttribute('alt')) ?? '';
			expect(hidden || alt !== '').toBe(true);
		}
	},
);

Then("its page's full images replace their blurred copies", async ({ page, ctx }) => {
	expect((await log(page)).sawCopy, 'the page showed its copies first').toBe(true);
	await expectFullyLoaded(lastPage(page));
	expect(await heard(lastPage(page))).toBe(ctx.heard);
});

Then("its page's full images replace their blurred copies with no fade", async ({ page }) => {
	const seen = await log(page);
	expect(seen.sawCopy, 'the page showed its copies first').toBe(true);
	await expectFullyLoaded(lastPage(page));
	// No transition or animation ran on its images while the copy gave way to the full image.
	expect(seen.animated).toBe(false);
});
