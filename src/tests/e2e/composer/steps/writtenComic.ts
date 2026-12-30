// Write my own: a comic the user writes, started from a title with no AI (REQ-494-1 … 3).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { SETTINGS_COOKIE } from '#lib/server/api/settings.ts';
import { Given, Then, When } from '../../bdd';
import { LibraryPage } from '../../library/pages/libraryPage';
import { storedComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { castLinks } from '../../workspace/steps/cast';
import { writeComic } from '../../writtenComic';
import { ComposerPage, modeNamed } from '../pages/composerPage';

When('I open the "Create New Comic" page and choose "Write it yourself"', async ({ page }) => {
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.chooseMode('written');
});

Then('the form shows "Title", the comic style and the image format', async ({ page }) => {
	const composer = new ComposerPage(page);
	await expect(composer.title).toBeVisible();
	await expect(composer.styleGroup).toBeVisible();
	await expect(composer.formatGroup).toBeVisible();
});

Then(
	'it has no URL, story, number of panels or instructions field, and no "Needs an OpenAI key" note',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(composer.source).toHaveCount(0);
		await expect(composer.panelCount).toHaveCount(0);
		await expect(composer.instructions).toHaveCount(0);
		await expect(composer.form.getByText(/needs an OpenAI key/i)).toHaveCount(0);
	},
);

// The key lives in a cookie only the server reads; without it this browser has none saved.
Given('I have not saved an OpenAI key', async ({ page }) => {
	await page.context().clearCookies({ name: SETTINGS_COOKIE.key });
	const names = (await page.context().cookies()).map(({ name }) => name);
	expect(names).not.toContain(SETTINGS_COOKIE.key);
});

When(
	/^I write a comic myself titled "([^"]*)" in the "([^"]*)" style in the format "([^"]*)"$/,
	async ({ page, ctx }, title: string, style: string, format: string) => {
		ctx.comicUrl = await writeComic(page, {
			title,
			style,
			format: modeNamed(format),
		});
	},
);

Then(
	'its comic page opens with the title {string}, {string} and no characters',
	async ({ page }, title: string, empty: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toHaveText(title);
		await expect(workspace.storyboard.getByText(empty, { exact: true })).toBeVisible();
		await expect(workspace.panels).toHaveCount(0);
		await expect(await castLinks(page)).toHaveCount(0);
	},
);

Then('my library lists {string}', async ({ page }, title: string) => {
	const library = new LibraryPage(page);
	await library.goto();
	await expect(library.tile(title)).toHaveCount(1);
});

When(
	'I choose "Write it yourself", leave "Title" empty and press "Create comic"',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.chooseMode('written');
		await composer.create();
	},
);

Then('"Title" says "Enter a title" and no comic is made', async ({ page, ctx }) => {
	const composer = new ComposerPage(page);
	await expect(composer.title).toHaveAccessibleDescription(m.titleMissing());
	await expect(composer.title).toBeFocused();
	await expect(page).toHaveURL(/\/new(\?|$)/);
	expect(await storedComics(page)).toHaveLength(ctx.comicsBefore ?? 0);
});

// REQ-1077-4: a comic this browser can't keep.

When('I write a comic myself titled {string}', async ({ page }, title: string) => {
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.fill({ mode: 'written', title });
	await composer.create();
});

Then('the title still reads {string}', async ({ page }, title: string) => {
	await expect(new ComposerPage(page).title).toHaveValue(title);
});
