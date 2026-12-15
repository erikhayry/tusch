import { CREATE_COMIC_ACTION } from '#lib/features/comics/contracts/createComic.ts';
import { CREATE_COVER_IMAGE_ACTION } from '#lib/features/comics/contracts/createCoverImage.ts';
import { CREATE_PANEL_IMAGE_ACTION } from '#lib/features/panels/contracts/createPanelImage.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../../../tests/e2e/addPanel';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { STYLE_CARDS } from '../../../../../../tests/e2e/comicStyles';
import { deleteCover } from '../../../../../../tests/e2e/cover';
import { ARTICLE_URL, storedComic } from '../../../../../../tests/e2e/createdComic';
import { saveGlobalInstructions } from '../../../../../../tests/e2e/globalInstructions';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, tabTo } from '../../../../../../tests/e2e/keyboard';
import { metaLine } from '../../../../../../tests/e2e/landingCopy';
import { LandingPage } from '../../../../test/utils/landingPage';
import { CreatePage } from '../utils/createPage';

const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const TYPED = 'Loose ink and flat colour';
const GLOBAL_INSTRUCTIONS = 'Keep every scene friendly';
// Sorting action names: the default sort compares UTF-16 code units, and a comparator says so.
const byText = (a: string, b: string) => a.localeCompare(b);

/** Type into the Custom style text area, replacing what it holds. */
async function describeStyle(page: Page, createPage: CreatePage, text: string) {
	await tabTo(page, createPage.customStyleInput);
	await page.keyboard.press('ControlOrMeta+A');
	await page.keyboard.insertText(text);
}

/** Open the form with a URL and the Custom card chosen, its description typed (when given). */
async function fillCustomForm(page: Page, description?: string) {
	const createPage = await new CreatePage(page).goto();
	await createPage.fillUrl(ARTICLE_URL);
	await createPage.chooseStyle(m.styleCustom());
	await expect(createPage.customStyleInput).toBeVisible();
	if (description !== undefined) {
		await describeStyle(page, createPage, description);
	}
	return createPage;
}

When('I choose the "Custom" comic style on the "Create New Comic" page', async ({ page }) => {
	await new CreatePage(page).goto();
	await new CreatePage(page).chooseStyle(m.styleCustom());
});

Then(
	'a required "Describe your style" text area appears below the style cards, its counter reading "0 of 500"',
	async ({ page }) => {
		const createPage = new CreatePage(page);
		await expect(createPage.customStyleInput).toBeVisible();
		await expect(createPage.customStyleInput).toHaveAttribute('required', '');
		const cards = await page.getByRole('group', { name: m.comicStyles() }).boundingBox();
		const field = await createPage.customStyleInput.boundingBox();
		expect(cards && field && field.y >= cards.y + cards.height).toBe(true);
		await expect(createPage.customStyleCount).toHaveText('0 of 500');
	},
);

Then('the counter follows what I type', async ({ page }) => {
	const createPage = new CreatePage(page);
	await describeStyle(page, createPage, TYPED);
	await expect(createPage.customStyleCount).toHaveText(`${TYPED.length} of 500`);
	await page.keyboard.type('!!');
	await expect(createPage.customStyleCount).toHaveText(`${TYPED.length + 2} of 500`);
});

When('I choose "Anime" again and make the comic', async ({ page, ctx }) => {
	const createPage = new CreatePage(page);
	await createPage.fillUrl(ARTICLE_URL);
	await tabTo(page, createPage.styleRadio(m.styleCustom()));
	// Custom is the last card, so one ArrowLeft per card before it reaches Anime. Each press must
	// land before the next, so the loop's awaits are the order the UI needs, not a slowdown.
	for (let presses = 0; presses < STYLE_CARDS().length - 1; presses++) {
		await page.keyboard.press('ArrowLeft');
	}
	await expect(createPage.styleRadio(m.styleAnime())).toBeChecked();
	const shownAfterAnime = (await createPage.customStyleInput.count()) > 0;

	const request = page.waitForRequest(
		(candidate) =>
			candidate.method() === 'POST' && candidate.url().includes(`?/${CREATE_COMIC_ACTION}`),
	);
	await createPage.submit();
	const body = (await request).postData() ?? '';
	await expect(page).toHaveURL(COMIC_URL);
	ctx.customStyle = { typed: TYPED, shownAfterAnime, body };
	ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
});

Then(
	`the text area is gone, my description isn't sent, and the comic's style is "Anime" with no description`,
	({ ctx }) => {
		expect(ctx.customStyle?.shownAfterAnime).toBe(false);
		expect(ctx.customStyle?.body).not.toContain(TYPED);
		expect(comicFrom(ctx).style).toBe('anime');
		expect(comicFrom(ctx).customStyle ?? null).toBeNull();
	},
);

When(
	'I try to make a comic in the "Custom" style with a description that is empty, 9 characters, only spaces, or 501 characters',
	async ({ page, ctx }) => {
		ctx.descriptionTries = [];
		const tooShort = page.getByText(m.customStyleTooShort(), { exact: true });
		const tooLong = page.getByText(m.customStyleTooLong(), { exact: true });
		// Sequential on purpose: each attempt submits the form and reads its answer before the next,
		// and the request listener belongs to one attempt. The loop's awaits are not a slowdown.
		for (const text of ['', 'x'.repeat(9), ' '.repeat(20), 'x'.repeat(501)]) {
			let posted = false;
			const onRequest = (request: { method(): string; url(): string }) => {
				posted ||= request.method() === 'POST' && request.url().includes('?/');
			};
			const createPage = await fillCustomForm(page, text);
			page.on('request', onRequest);
			// Let the server's rules answer, not the browser's.
			await createPage.submitToServer();
			await expect(tooShort.or(tooLong)).toBeVisible();
			page.off('request', onRequest);
			ctx.descriptionTries.push({
				length: text.length,
				message: (await tooLong.isVisible()) ? m.customStyleTooLong() : m.customStyleTooShort(),
				posted,
				onCreatePage: page.url().endsWith('/comic/create'),
			});
		}
	},
);

Then(
	/^the text area shows "Describe your style in at least 10 characters" \(or "Keep the description to 500 characters or fewer" for 501\) and no comic is made$/,
	({ ctx }) => {
		expect(ctx.descriptionTries).toHaveLength(4);
		for (const attempt of ctx.descriptionTries ?? []) {
			expect(attempt.message).toBe(
				attempt.length > 500 ? m.customStyleTooLong() : m.customStyleTooShort(),
			);
			expect(attempt.posted).toBe(false);
			expect(attempt.onCreatePage).toBe(true);
		}
	},
);

Then('a description of 10 or of 500 characters makes the comic', async ({ page }) => {
	// Sequential on purpose: each comic is made from the form before the next one is filled in.
	for (const text of ['x'.repeat(10), 'y'.repeat(500)]) {
		const createPage = await fillCustomForm(page, text);
		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
	}
});

Given(
	'I made a comic from the article {string} in the "Custom" style, described {string}',
	async ({ page, ctx }, url: string, description: string) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl(url);
		await createPage.chooseStyle(m.styleCustom());
		await describeStyle(page, createPage, description);
		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
		ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	},
);

When(
	'I make its cover, a panel image and an inserted panel, and later a new panel image',
	async ({ page, ctx, $testInfo }) => {
		// Four generations through the UI take longer than the 10 s default on a busy machine.
		$testInfo.setTimeout(60_000);
		const comic = comicFrom(ctx);
		const [first] = comic.panels;
		const requests: NonNullable<typeof ctx.imageRequests> = (ctx.imageRequests = []);
		for (const action of [CREATE_COVER_IMAGE_ACTION, CREATE_PANEL_IMAGE_ACTION]) {
			page.on('request', (request) => {
				if (request.method() === 'POST' && request.url().includes(`?/${action}`)) {
					requests.push({ action, body: request.postData() ?? '' });
				}
			});
		}
		await saveGlobalInstructions(page, GLOBAL_INSTRUCTIONS);
		ctx.globalInstructions = GLOBAL_INSTRUCTIONS;
		const generatedImage = page.getByRole('img', { name: 'mock alt text' }).first();
		const panelPage = (id: string) => gotoHydrated(page, `/comic/${comic.id}/${id}`);

		// A panel image.
		await panelPage(first.id);
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(generatedImage).toBeVisible();

		// A cover: remove the one the comic was made with, then make it again.
		await gotoHydrated(page, `/comic/${comic.id}`);
		await deleteCover(page);
		await activate(page, page.getByRole('button', { name: m.addCover(), exact: true }));
		await expect(page.getByRole('button', { name: m.deleteCover(), exact: true })).toBeVisible();

		// An inserted panel, and its image.
		await panelPage(first.id);
		await addPanelThroughPopup(
			page,
			page.getByRole('button', { name: m.addPanelAfter({ number: 1 }) }),
		);
		await expect(page.getByRole('progressbar')).toBeHidden();
		const inserted = (await storedComic(page, comic.id)).panels.find(
			({ id }) => !comic.panels.some((panel) => panel.id === id),
		);
		expect(inserted, 'the panel was inserted').toBeDefined();
		await panelPage(inserted?.id ?? '');
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(generatedImage).toBeVisible();

		// Later, a new image for the first panel.
		await panelPage(first.id);
		await activate(page, page.getByRole('button', { name: m.generateNewImage() }));
		await expect(page.getByRole('button', { name: m.generateNewImage() })).toBeVisible();
		await expect.poll(() => requests.length).toBe(4);
	},
);

Then(
	'each of them is made with my description in place of a preset style, and my global instructions still follow it',
	({ ctx }) => {
		const description = comicFrom(ctx).customStyle;
		expect(description).toBeTruthy();
		expect(ctx.imageRequests?.map(({ action }) => action).sort(byText)).toEqual(
			[
				CREATE_COVER_IMAGE_ACTION,
				CREATE_PANEL_IMAGE_ACTION,
				CREATE_PANEL_IMAGE_ACTION,
				CREATE_PANEL_IMAGE_ACTION,
			].sort(byText),
		);
		// The mock gives no image to a prompt without exactly one style (this one, never a preset)
		// or with the global instructions before it, so the images above prove the prompt's shape.
		for (const { body } of ctx.imageRequests ?? []) {
			expect(body).toContain(description);
			expect(body).toContain(ctx.globalInstructions);
		}
	},
);

Then('its card in my library shows the style {string}', async ({ page, ctx }, style: string) => {
	const comic = comicFrom(ctx);
	const landingPage = await new LandingPage(page).goto();
	await expect(landingPage.card(comic.title)).toContainText(style);
	await expect(
		landingPage.card(comic.title).getByText(metaLine(comic), { exact: true }),
	).toBeVisible();
});

/** Open the comic's page and check its "Comic settings" show the style and its description. */
export async function expectSettingsShowStyle(page: Page, comic: Comic, style: string) {
	await gotoHydrated(page, `/comic/${comic.id}`);
	const settings = page
		.getByRole('heading', { name: m.comicSettings(), exact: true })
		.locator('xpath=ancestor::*[self::section or self::div][1]');
	const shown = page.locator('dt', { hasText: m.comicStyle() }).locator('+ dd');
	await expect(shown).toHaveText(new RegExp(String.raw`^\s*${style}`));
	await expect(settings.getByText(comic.customStyle ?? '', { exact: true })).toBeVisible();
	await expect(page.getByRole('textbox', { name: m.customStyleLabel() })).toHaveCount(0);
}

Then(
	`its "Comic settings" show the style {string} with my description under it, which I can't edit there`,
	async ({ page, ctx }, style: string) => {
		await expectSettingsShowStyle(page, comicFrom(ctx), style);
	},
);
