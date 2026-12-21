// Small copies of images, kept beside each stored image file (#902).
import { expect } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { filesOf, makeImage, stored } from '../../panelImages';
import { expectFullyLoaded, expectSmallCopiesBeside } from '../../smallCopies';
import {
	allStoredFiles,
	isSmallCopy,
	loseSmallCopies,
	ownImageFiles,
	smallCopyOf,
} from '../../storage';

/** The files of the cover and panel 1's image, the pictures a comic page shows at once. */
const shownFiles = async (...args: Parameters<typeof stored>) => {
	const comic = await stored(...args);
	return [...filesOf(comic.cover), ...filesOf(comic.panels[0]?.image)];
};

When('I generate an image for panel {int}', async ({ page, ctx }, number: number) => {
	await makeImage(page, ctx, number);
});

Then(
	"the cover, panel 1's image and each character's pictures each have a small copy kept beside them",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const files = ownImageFiles(comic);
		for (const file of await shownFiles(page, ctx)) {
			expect(files).toContain(file);
		}
		await expectSmallCopiesBeside(page, files);
	},
);

Given('I made a comic whose small image copies the browser lost', async ({ page, ctx }) => {
	ctx.comicUrl = await createComic(page);
	await makeImage(page, ctx);
	await loseSmallCopies(page);
	expect((await allStoredFiles(page)).filter(isSmallCopy)).toEqual([]);
	// Away from the comic, so the next view reads its images afresh.
	await gotoHydrated(page, '/settings');
});

Then('its images show in full', async ({ page }) => {
	await expectFullyLoaded(page.getByRole('main'));
});

Then(
	'each image shown has a small copy kept beside it again, also after I reload',
	async ({ page, ctx }) => {
		const files = await shownFiles(page, ctx);
		await expectSmallCopiesBeside(page, files);
		await page.reload();
		await expectFullyLoaded(page.getByRole('main'));
		await expectSmallCopiesBeside(page, files);
	},
);

Then("the first image's small copy is deleted with it", async ({ page, ctx }) => {
	const [first = [], ...later] = ctx.imageFiles ?? [];
	expect(first.length).toBeGreaterThan(0);
	// The images still in the comic keep theirs, so a copy isn't missing for the wrong reason.
	await expectSmallCopiesBeside(page, later.flat());
	const files = await allStoredFiles(page);
	for (const file of first) {
		expect(files).not.toContain(smallCopyOf(file));
	}
});

Then("none of the comic's images or their small copies is left", async ({ page }) => {
	await expect.poll(() => allStoredFiles(page)).toEqual([]);
});
