import { m } from '#lib/paraglide/messages.js';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { activate, tabTo } from '../../../../../../tests/e2e/keyboard';
import { CreatePage } from '../utils/createPage';
import { expectSettingsShowStyle } from './customStyle';

export const GENERATE = m.generateStyle();
const GENERATE_AGAIN = m.generateStyleAgain();
const GENERATING = m.generatingStyle();
const NEEDS_WORDS = m.generateStyleNeedsWords();
const NO_PICTURE = m.stylePictureFailed();
const ORIGIN = 'http://localhost:4173';
const GENERATE_REQUEST = /\?\/generate-style/;
const WORDS = 'moody 90s neon cyberpunk';

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** The Custom card's label holds its frame: an empty box, or the example picture. */
export const picture = (page: Page) => page.locator('label[for="style-custom"] img');
export const frame = (page: Page) =>
	page.locator('label[for="style-custom"] span[aria-hidden="true"]');

export async function typeWords(page: Page, words: string) {
	const { customStyleInput } = new CreatePage(page);
	await tabTo(page, customStyleInput);
	await page.keyboard.press('ControlOrMeta+A');
	if (words === '') {
		await page.keyboard.press('Delete');
	} else {
		await page.keyboard.insertText(words);
	}
}

/** Press the generate button and wait until the form holds a new description and picture. */
async function generate(page: Page, name: string) {
	await activate(page, button(page, name));
	await expect(button(page, GENERATE_AGAIN)).toBeVisible();
	await expect(picture(page)).toBeVisible();
}

/** What the mock made from `words`: a description holding them, which the form now shows. */
export async function generateFrom(page: Page, name: string, words: string) {
	await typeWords(page, words);
	await generate(page, name);
	return new CreatePage(page).customStyleInput.inputValue();
}

async function failWith(page: Page, key: string) {
	// The mock fails a request whose API key holds a marker, so the typed words stay as written.
	await page.context().addCookies([{ name: KEY_COOKIE_NAME, value: key, url: ORIGIN }]);
}

When(
	'I type {string} in "Describe your style" and press "Generate style"',
	async ({ page, ctx }, words: string) => {
		const gate = Promise.withResolvers<void>();
		await page.route(GENERATE_REQUEST, async (route) => {
			await gate.promise;
			await route.continue();
		});
		await typeWords(page, words);
		await activate(page, button(page, GENERATE));
		ctx.generatedStyle = { words, description: '' };
		ctx.releaseGenerating = () => gate.resolve();
	},
);

Then(
	`while it works I see "Generating style…" and can't press the button again`,
	async ({ page, ctx }) => {
		await expect(page.getByText(GENERATING).first()).toBeVisible();
		await expect(page.getByRole('button', { name: GENERATING })).toBeDisabled();
		ctx.releaseGenerating?.();
	},
);

Then(
	'"Describe your style" then holds a longer description made from my words, which I can still edit',
	async ({ page, ctx }) => {
		const { customStyleInput } = new CreatePage(page);
		const words = ctx.generatedStyle?.words ?? '';
		// The description arrives when the released request answers, so wait until it replaces the words.
		await expect(customStyleInput).not.toHaveValue(words);
		await expect(customStyleInput).toHaveValue(new RegExp(words));
		const description = await customStyleInput.inputValue();
		expect(description.length).toBeGreaterThan(words.length);
		expect(description.length).toBeLessThanOrEqual(500);
		await expect(customStyleInput).toBeEditable();
		if (ctx.generatedStyle) {
			ctx.generatedStyle.description = description;
		}
	},
);

Then(
	'the "Custom" card shows an example picture at 4:3 in place of its empty frame, which a screen reader skips',
	async ({ page }) => {
		const image = picture(page);
		await expect(image).toBeVisible();
		await expect(image).toHaveAttribute('alt', '');
		const box = await image.boundingBox();
		expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(4 / 3, 1);
		await expect(frame(page)).toHaveCount(0);
	},
);

Then('the button now reads "Generate again"', async ({ page }) => {
	await expect(button(page, GENERATE_AGAIN)).toBeVisible();
	await expect(button(page, GENERATE)).toHaveCount(0);
});

When(
	'I press "Generate style" with "Describe your style" empty or only spaces',
	async ({ page, ctx }) => {
		ctx.generateRequests = [];
		page.on('request', (request) => {
			if (GENERATE_REQUEST.test(request.url())) {
				ctx.generateRequests?.push(request.url());
			}
		});
		const { customStyleInput } = new CreatePage(page);
		// Sequential on purpose: each attempt reads its answer before the next one types over it.
		for (const words of ['', '   ']) {
			await typeWords(page, words);
			await activate(page, button(page, GENERATE));
			await expect(page.getByText(NEEDS_WORDS, { exact: true })).toBeVisible();
			await expect(customStyleInput).toHaveAccessibleDescription(new RegExp(NEEDS_WORDS));
		}
	},
);

Then(
	'the text area shows "Write a few words about the style first", nothing is sent, and the frame stays empty',
	async ({ page, ctx }) => {
		await expect(page.getByText(NEEDS_WORDS, { exact: true })).toBeVisible();
		expect(ctx.generateRequests).toEqual([]);
		await expect(picture(page)).toHaveCount(0);
		await expect(frame(page)).toBeVisible();
	},
);

Given('I generated a style from {string}', async ({ page, ctx }, words: string) => {
	const createPage = await new CreatePage(page).goto();
	await createPage.chooseStyle('Custom');
	const description = await generateFrom(page, GENERATE, words);
	ctx.generatedStyle = { words, description };
	ctx.pictureBefore = await picture(page).getAttribute('src');
});

When(
	'I change the description to {string} and press "Generate again"',
	async ({ page, ctx }, words: string) => {
		await typeWords(page, words);
		await generate(page, GENERATE_AGAIN);
		ctx.generatedStyle = { words, description: ctx.generatedStyle?.description ?? '' };
	},
);

Then(
	'the description is replaced by a new one made from {string}, and the picture by a new one',
	async ({ page, ctx }, words: string) => {
		const { customStyleInput } = new CreatePage(page);
		await expect(customStyleInput).toHaveValue(new RegExp(words));
		await expect(customStyleInput).not.toHaveValue(new RegExp(WORDS));
		expect(await customStyleInput.inputValue()).not.toBe(ctx.generatedStyle?.description);
		// A new picture is a new image source, not the first one left in place.
		await expect(picture(page)).not.toHaveAttribute('src', ctx.pictureBefore ?? '');
	},
);

Given(
	'I generated a style from {string} and edited the description',
	async ({ page, ctx }, words: string) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.chooseStyle('Custom');
		const generated = await generateFrom(page, GENERATE, words);
		const edited = `${generated} Painted with thick brush strokes.`.slice(0, 500);
		await typeWords(page, edited);
		await createPage.fillUrl('https://example.com/article');
		ctx.generatedStyle = { words, description: edited };
	},
);

Then(
	'its "Comic settings" show the style {string} with my edited description under it',
	async ({ page, ctx }, style: string) => {
		const comic = comicFrom(ctx);
		expect(comic.customStyle).toBe(ctx.generatedStyle?.description);
		await expectSettingsShowStyle(page, comic, style);
	},
);

Given('I chose the "Custom" comic style and typed {string}', async ({ page }, words: string) => {
	const createPage = await new CreatePage(page).goto();
	await createPage.chooseStyle('Custom');
	await typeWords(page, words);
});

When('I press "Generate style" and the AI fails', async ({ page }) => {
	await failWith(page, 'mock-error:upstream');
	await activate(page, button(page, GENERATE));
});

Then(
	'I see an error, never raw JSON or "Internal Error", "Describe your style" still reads {string} and the frame stays empty',
	async ({ page }, words: string) => {
		const { error, customStyleInput } = new CreatePage(page);
		await expect(error).toBeVisible();
		await expect(error).not.toContainText('{');
		await expect(error).not.toContainText('Internal Error');
		await expect(customStyleInput).toHaveValue(words);
		await expect(picture(page)).toHaveCount(0);
		await expect(frame(page)).toBeVisible();
	},
);

Then('I can still make the comic with my own words', async ({ page }) => {
	const createPage = new CreatePage(page);
	await createPage.fillUrl('https://example.com/article');
	// The key that made the AI fail is replaced, as a user would fix it in Settings.
	await page.context().clearCookies();
	await createPage.submit();
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
});

When(
	'I press "Generate style" and the description is made but the picture isn\'t',
	async ({ page }) => {
		await typeWords(page, WORDS);
		await failWith(page, 'mock-error:no-image');
		await activate(page, button(page, GENERATE));
	},
);

Then(
	'"Describe your style" holds the new description, the frame stays empty, and I see "The example picture couldn\'t be made"',
	async ({ page }) => {
		const { customStyleInput } = new CreatePage(page);
		await expect(page.getByText(NO_PICTURE)).toBeVisible();
		await expect(customStyleInput).toHaveValue(new RegExp(WORDS));
		expect((await customStyleInput.inputValue()).length).toBeGreaterThan(WORDS.length);
		await expect(picture(page)).toHaveCount(0);
		await expect(frame(page)).toBeVisible();
	},
);
