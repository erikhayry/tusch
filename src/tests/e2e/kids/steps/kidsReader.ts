// Reading a kids comic (#759).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { kidsComicAddress } from '../../kidsComic';
import { downloadFile, openFile } from '../../reader/downloadedFile';
import { LANDSCAPE, ReaderPage } from '../../reader/pages/readerPage';

const readerOf = (page: import('@playwright/test').Page, url: string) =>
	new ReaderPage(page, kidsComicAddress(url));

When('I read my kids comic on a wide screen', async ({ page, ctx }) => {
	await page.setViewportSize(LANDSCAPE);
	await readerOf(page, ctx.comicUrl!).goto();
});

Then(
	'the viewer shows {string} on the cover, then panel 1 with {string} and {string}',
	async ({ page, ctx }, title: string, speech: string, box: string) => {
		const reader = readerOf(page, ctx.comicUrl!);
		await expect(reader.title).toHaveText(title);
		await expect(reader.panelHeadings).toHaveText([m.panelNumber({ number: 1 })]);
		const panel = reader.panelHeadings.first().locator('xpath=..');
		await expect(panel).toContainText(speech);
		await expect(panel).toContainText(box);
		// The cover comes first, then the panel, one under the other.
		const cover = await reader.title.boundingBox();
		const first = await reader.panelHeadings.first().locator('xpath=..').boundingBox();
		expect(first!.y).toBeGreaterThan(cover!.y);
	},
);

Then(
	'the end card says {string} and {string}, with no next episode to make',
	async ({ page, ctx }, end: string, words: string) => {
		const reader = readerOf(page, ctx.comicUrl!);
		await expect(reader.endCard.getByText(end, { exact: true })).toBeVisible();
		await expect(reader.endCard.getByText(words, { exact: true })).toBeVisible();
		await expect(reader.endCard.getByRole('link', { name: m.makeNextEpisode() })).toHaveCount(0);
	},
);

When('I download it and open the saved file', async ({ page, ctx }) => {
	await openFile(page, await downloadFile(readerOf(page, ctx.comicUrl!)));
});

Then('the file ends with {string} and {string}', async ({ page }, end: string, words: string) => {
	const card = page.getByRole('region', { name: m.theEnd() });
	await expect(card.getByText(end, { exact: true })).toBeVisible();
	await expect(card.getByText(words, { exact: true })).toBeVisible();
});
