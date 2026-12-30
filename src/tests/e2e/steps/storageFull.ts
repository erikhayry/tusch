// A browser with no room left for the comics (#1077): saving the comics fails the way the
// browser reports it, and the scenario lifts that before it reloads.
import { expect, type Page } from '@playwright/test';
import { Given, Then } from '../bdd';
import { storedComics, storedFiles } from '../storage';

/**
 * Makes `localStorage.setItem` throw `QuotaExceededError` for the comics, while this tab's
 * `tusch-full` is set. Armed once per tab, so a reload keeps it until the scenario lifts it.
 */
function armFullStorage() {
	try {
		if (sessionStorage.getItem('tusch-full-armed') === null) {
			sessionStorage.setItem('tusch-full-armed', '1');
			sessionStorage.setItem('tusch-full', '1');
		}
	} catch {
		// No storage before the first page; the next load arms it.
		return;
	}
	const original = Storage.prototype.setItem;
	Storage.prototype.setItem = function (key: string, value: string) {
		if (
			this === localStorage &&
			key === 'comics_db' &&
			sessionStorage.getItem('tusch-full') === '1'
		) {
			throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
		}
		return original.call(this, key, value);
	};
}

/** Whether the tab has stored anything yet: before its first page it has no storage to read. */
const onApp = (page: Page) => page.url().startsWith('http');

Given("this browser can't save any more", async ({ page, ctx }) => {
	await page.addInitScript(armFullStorage);
	ctx.keptStored = onApp(page)
		? { comics: JSON.stringify(await storedComics(page)), files: await storedFiles(page) }
		: { comics: '[]', files: [] };
	if (onApp(page)) {
		await page.evaluate(armFullStorage);
	}
	ctx.cannotSave = true;
});

/** Lets the comics be saved again, as a browser that freed some space would. */
async function liftFullStorage(page: Page, ctx: { cannotSave?: boolean }) {
	await page.evaluate(() => sessionStorage.removeItem('tusch-full'));
	ctx.cannotSave = false;
}

// The messages each say what could not be kept: a Pages comic's change, a delete, a new comic.
Then(
	/^I see "([^"]*(?:saved|deleted|Couldn't save|Couldn't change the pages)[^"]*)"$/,
	async ({ page }, message: string) => {
		await expect(page.getByText(message, { exact: true }).first()).toBeVisible();
	},
);

Then('after a reload the comic is as it was', async ({ page, ctx }) => {
	await liftFullStorage(page, ctx);
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expect(page.getByRole('main')).toBeVisible();
	expect(JSON.stringify(await storedComics(page))).toBe(ctx.keptStored?.comics);
	expect(await storedFiles(page)).toEqual(ctx.keptStored?.files);
});
