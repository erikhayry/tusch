import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { storedComic } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

Given('I changed its title to {string}', async ({ page, ctx }, title: string) => {
	ctx.originalTitle = (await storedComic(page, ctx.comicUrl!)).title;
	const workspace = new WorkspacePage(page);
	await workspace.rename(title);
	await expect(workspace.title).toHaveText(title.trim());
});

When('I change its title to {string}', async ({ page, ctx }, title: string) => {
	ctx.originalTitle = (await storedComic(page, ctx.comicUrl!)).title;
	await new WorkspacePage(page).rename(title);
});

When(
	'I start editing its title, type {string} and cancel',
	async ({ page, ctx }, title: string) => {
		ctx.originalTitle = (await storedComic(page, ctx.comicUrl!)).title;
		const workspace = new WorkspacePage(page);
		await workspace.editTitle.focus();
		await page.keyboard.press('Enter');
		await expect(workspace.titleField).toBeFocused();
		await page.keyboard.press('ControlOrMeta+A');
		await page.keyboard.insertText(title);
		await page.keyboard.press('Escape');
	},
);

Then('the comic page shows the title {string}', async ({ page, ctx }, title: string) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.title).toHaveText(title);
	await expect.poll(async () => (await storedComic(page, ctx.comicUrl!)).title).toBe(title);
});

Then('the comic page still shows its original title', async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.title).toHaveText(ctx.originalTitle!);
	await expect(workspace.editTitle).toBeFocused();
	expect((await storedComic(page, ctx.comicUrl!)).title).toBe(ctx.originalTitle);
});

Then('I see "Enter a title"', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.titleField).toHaveAccessibleDescription(m.titleRequired());
	await expect(workspace.titleField).toHaveAttribute('aria-invalid', 'true');
	await expect(workspace.titleField).toBeFocused();
});

Then('the comic keeps its original title', async ({ page, ctx }) => {
	expect((await storedComic(page, ctx.comicUrl!)).title).toBe(ctx.originalTitle);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(new WorkspacePage(page).title).toHaveText(ctx.originalTitle!);
});

// REQ-398-6: v1 put example comics in a new visitor's library; v2 still reads them.

/** The snapshot v1 saved with its example comics (src/tests/fixtures/README.md). */
const EXAMPLES = readFileSync(
	path.resolve(import.meta.dirname, '../../../fixtures/comics-db-v2-examples.json'),
	'utf8',
);
const [EXAMPLE] = (JSON.parse(EXAMPLES) as { comics: { id: string; title: string }[] }).comics;

Given('my browser stores an example comic from an earlier visit', async ({ page }) => {
	await page.addInitScript((snapshot) => {
		// Only on the first load: a reload keeps what the app has written since.
		if (localStorage.getItem('comics_db') === null) {
			localStorage.setItem('comics_db', snapshot);
		}
	}, EXAMPLES);
});

When('I open it and change its title to {string}', async ({ page, ctx }, title: string) => {
	ctx.comicUrl = `/comic/${EXAMPLE!.id}`;
	await gotoHydrated(page, ctx.comicUrl);
	const workspace = new WorkspacePage(page);
	await expect(workspace.title).toHaveText(EXAMPLE!.title);
	await workspace.rename(title);
});
