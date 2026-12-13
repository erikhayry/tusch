import { m } from '#lib/paraglide/messages.js';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect } from '@playwright/test';
import { Given, Then, When } from '../../../../../../tests/e2e/bdd';
import {
	imageFormatSelect,
	formatNamed,
	IMAGE_FORMATS,
} from '../../../../../../tests/e2e/imageFormat';
import { storedComics } from '../../../../../../tests/e2e/storage';
import {
	chooseWriteYourself,
	startChoice,
	titleField,
	writeComic,
} from '../../../../../../tests/e2e/writtenComic';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { LandingPage } from '../../../../test/utils/landingPage';
import { CreatePage } from '../utils/createPage';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';

// The scenario says "Portrait"; the choice reads "Portrait only".
const IMAGE_FORMAT_LABELS: string[] = Object.values(IMAGE_FORMATS).map((label) => label());

When('I open the "Create New Comic" page and choose "Write it yourself"', async ({ page }) => {
	await chooseWriteYourself(page);
});

Then('the form shows "Title", the comic style and the image format', async ({ page }) => {
	const createPage = new CreatePage(page);
	await expect(
		startChoice(page).getByRole('radio', { name: m.createComicWriteYourself() }),
	).toBeChecked();
	await expect(titleField(page)).toBeVisible();
	await expect(createPage.styleRadio(m.styleNoir())).toBeVisible();
	await expect(imageFormatSelect(page)).toBeVisible();
	await expect(page.getByText(m.createComicWriteYourselfHint())).toBeVisible();
	// The article choice stays beside it, named and explained.
	await expect(
		startChoice(page).getByRole('radio', { name: m.createComicFromSource() }),
	).not.toBeChecked();
	await expect(page.getByText(m.createComicFromSourceHint())).toBeVisible();
});

Then(
	'it has no URL, story, number of panels or instructions field, and no "Needs an OpenAI key" note',
	async ({ page }) => {
		const createPage = new CreatePage(page);
		await expect(createPage.urlInput).toHaveCount(0);
		await expect(createPage.storyInput).toHaveCount(0);
		await expect(createPage.panelCountInput).toHaveCount(0);
		await expect(createPage.instructionsInput).toHaveCount(0);
		await expect(page.getByText(m.createComicNeedsKey())).toHaveCount(0);
	},
);

Given('I have not saved an OpenAI key', async ({ page }) => {
	// Each test starts with fresh storage; the key lives in a cookie, so none means none saved.
	// Other cookies (the language) may exist once a page has loaded.
	const names = (await page.context().cookies()).map(({ name }) => name);
	expect(names).not.toContain(KEY_COOKIE_NAME);
});

When(
	'I write a comic myself titled {string} in the {string} style with {string} images',
	async ({ page, ctx }, title: string, style: string, format: string) => {
		const id = await writeComic(page, title, {
			style,
			imageFormat: formatNamed(IMAGE_FORMAT_LABELS.includes(format) ? format : `${format} only`),
		});
		ctx.comic = await storedComic(page, id);
	},
);

When(
	'I choose "Write it yourself", leave "Title" empty and press "Create comic"',
	async ({ page, ctx }) => {
		const createPage = await chooseWriteYourself(page);
		ctx.comicsBefore = (await storedComics(page)).length;
		await typeInto(page, titleField(page), '');
		// Skip the browser's own validation so the app's check is what answers.
		await page
			.locator('form')
			.filter({ has: createPage.submitButton })
			.evaluate((form) => {
				form.setAttribute('novalidate', '');
			});
		await activate(page, createPage.submitButton);
	},
);

Then('"Title" says "Enter a title" and no comic is made', async ({ page, ctx }) => {
	await expect(page.getByText(m.titleRequired(), { exact: true })).toBeVisible();
	await expect(titleField(page)).toHaveAccessibleDescription(new RegExp(m.titleRequired()));
	await expect(page).toHaveURL(/\/comic\/create/);
	expect((await storedComics(page)).length).toBe(ctx.comicsBefore);
});

Then(
	'its comic page opens with the title {string}, {string} and no characters',
	async ({ page }, title: string, noPanels: string) => {
		expect(noPanels).toBe(m.noPanelsYet());
		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible();
		await expect(page.getByText(noPanels, { exact: true })).toBeVisible();
		await expect(page.getByRole('list', { name: m.characters(), exact: true })).toHaveCount(0);
	},
);

Then('my library lists {string}', async ({ page }, title: string) => {
	await gotoHydrated(page, '/');
	await expect(new LandingPage(page).readLink(title)).toBeVisible();
});
