// How much storage the comics use (#1031).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { LibraryPage } from '../../library/pages/libraryPage';
import { ownImageFiles, storedComic } from '../../storage';
import { SettingsPage } from '../pages/settingsPage';

const MB = 1_000_000;

/** Pads one of the comic's stored images, which still shows: a decoder stops at its end. */
async function growImages(page: Page, address: string, megabytes: number) {
	const [file] = ownImageFiles(await storedComic(page, address));
	await page.evaluate(
		async ([name, extra]) => {
			const root = await navigator.storage.getDirectory();
			const handle = await root.getFileHandle(name);
			const image = await handle.getFile();
			const writable = await handle.createWritable();
			await writable.write(new Blob([image, new Uint8Array(extra)]));
			await writable.close();
		},
		[file!, megabytes * MB] as const,
	);
}

/** Every file and list the app keeps, in whole megabytes, added up here on its own. */
const megabytesKept = (page: Page) =>
	page.evaluate(async () => {
		let sum = 0;
		for await (const handle of (await navigator.storage.getDirectory()).values()) {
			sum += (await (handle as FileSystemFileHandle).getFile()).size;
		}
		for (const key of ['comics_db', 'saved_styles_db']) {
			sum += new TextEncoder().encode(localStorage.getItem(key) ?? '').length;
		}
		return Math.round(sum / 1_000_000);
	});

Given('its images take {int} MB more than they did', async ({ page, ctx }, megabytes: number) => {
	await growImages(page, ctx.comicUrl!, megabytes);
});

Given(
	"the first one's images take {int} MB more than they did",
	async ({ page, ctx }, megabytes: number) => {
		await growImages(page, ctx.comicUrls![0]!, megabytes);
	},
);

Given("my browser doesn't say how much it allows", async ({ page }) => {
	await page.addInitScript(() => {
		navigator.storage.estimate = () => Promise.reject(new TypeError('Not allowed here'));
	});
});

When('I delete the first one from my library', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	const { pathname } = new URL(ctx.comicUrls![0]!, 'http://tusch');
	await library.delete(library.tiles.filter({ has: page.locator(`a[href="${pathname}"]`) }));
});

const saysStorage = async (page: Page, text: string | RegExp) => {
	const { storageGroup } = new SettingsPage(page);
	await storageGroup.scrollIntoViewIfNeeded();
	await expect(storageGroup.getByRole('paragraph')).toHaveText(text);
};

Then(
	'"Storage" says what everything I saved takes in this browser, and what it allows',
	async ({ page }) => {
		const kept = await megabytesKept(page);
		expect(kept).toBeGreaterThanOrEqual(12);
		await saysStorage(page, new RegExp(`use ${kept} MB of the [\\d.,]+ [MG]B or so`));
	},
);

Then('"Storage" says my comics use less than 1 MB', async ({ page }) => {
	await saysStorage(page, /use less than 1 MB of/);
});

Then('"Storage" says what my comics use, and nothing about what is allowed', async ({ page }) => {
	await saysStorage(page, m.storageUsed({ size: m.storageUnderOne({ size: '1 MB' }) }));
});

Then('"Storage" says that nothing is saved yet', async ({ page }) => {
	const swedish = (await page.evaluate(() => document.documentElement.lang)).startsWith('sv');
	const locale = swedish ? 'sv-se' : 'en';
	await expect(new SettingsPage(page, locale).storageGroup.getByRole('paragraph')).toHaveText(
		m.storageEmpty({}, { locale }),
	);
});
