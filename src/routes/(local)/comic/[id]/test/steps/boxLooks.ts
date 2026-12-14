import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { activate, chooseOption } from '../../../../../../tests/e2e/keyboard';

const lookSelect = (page: Page, which: 'captions' | 'speech bubbles') =>
	page.getByRole('combobox', {
		name: which === 'captions' ? m.captionLook() : m.speechBubbleLook(),
		exact: true,
	});

async function selectedLook(page: Page, which: 'captions' | 'speech bubbles') {
	return lookSelect(page, which).evaluate(
		(element) => (element as HTMLSelectElement).selectedOptions[0]?.textContent?.trim() ?? '',
	);
}

/** The form's own heading and hint, so their copy is proven to be shown. */
async function expectBoxLooksForm(page: Page) {
	await expect(page.getByText(m.boxLooks(), { exact: true })).toBeVisible();
	await expect(page.getByText(m.boxLooksHint(), { exact: true })).toBeVisible();
	await expect(lookSelect(page, 'captions')).toBeVisible();
}

When('I open the comic page', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
});

When(
	/^I choose the "(.+)" look for (captions|speech bubbles) in Comic settings and save it$/,
	async ({ page, ctx }, style: string, which: 'captions' | 'speech bubbles') => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		// Fail here, clearly, when the setting is missing, instead of tabbing through the page.
		await expect(lookSelect(page, which)).toBeVisible();
		await chooseOption(page, lookSelect(page, which), style);
		await expect.poll(() => selectedLook(page, which)).toBe(style);
		await activate(page, page.getByRole('button', { name: m.saveBoxLooks(), exact: true }));
		// The save is a client command: wait until it is stored, or a navigation can outrun it.
		await expect.poll(async () => 'boxLooks' in (await storedComic(page, comic.id))).toBe(true);
	},
);

Then(
	'Comic settings shows {string} as the look of captions and of speech bubbles',
	async ({ page }, style: string) => {
		await expectBoxLooksForm(page);
		await expect.poll(() => selectedLook(page, 'captions')).toBe(style);
		await expect.poll(() => selectedLook(page, 'speech bubbles')).toBe(style);
	},
);

Then(
	'Comic settings shows {string} as the look of captions and {string} as the look of speech bubbles',
	async ({ page }, captions: string, bubbles: string) => {
		await expectBoxLooksForm(page);
		await expect.poll(() => selectedLook(page, 'captions')).toBe(captions);
		await expect.poll(() => selectedLook(page, 'speech bubbles')).toBe(bubbles);
	},
);
