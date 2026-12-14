import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { activate, chooseOption, typeInto } from '../../../../../../tests/e2e/keyboard';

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

type Box = 'captions' | 'speech bubbles';

const ownColourCheckbox = (page: Page, which: Box) =>
	page.getByRole('checkbox', {
		name: which === 'captions' ? m.ownCaptionColour() : m.ownBubbleColour(),
		exact: true,
	});

// Only the checked boxes show their code field, so one is on screen at a time in a scenario.
const colourCodeField = (page: Page) =>
	page.getByRole('textbox', { name: m.colourCode(), exact: true });

const saveLooks = (page: Page) =>
	activate(page, page.getByRole('button', { name: m.saveBoxLooks(), exact: true }));

async function giveOwnColour(page: Page, comicId: string, which: Box, code: string) {
	await gotoHydrated(page, `/comic/${comicId}`);
	// Fail here, clearly, when the setting is missing, instead of tabbing through the page.
	await expect(ownColourCheckbox(page, which)).toBeVisible();
	if (!(await ownColourCheckbox(page, which).isChecked())) {
		await activate(page, ownColourCheckbox(page, which), 'Space');
	}
	await expect(page.getByText(m.ownColourHint(), { exact: true }).first()).toBeVisible();
	await typeInto(page, colourCodeField(page), code);
	await saveLooks(page);
}

Given(
	/^I gave the (captions|speech bubbles) my own colour "(.*)"$/,
	async ({ page, ctx }, which: Box, code: string) => {
		const comic = comicFrom(ctx);
		await giveOwnColour(page, comic.id, which, code);
		await expect
			.poll(async () => JSON.stringify(await storedComic(page, comic.id)))
			.toContain(code);
	},
);

When(
	/^I give the (captions|speech bubbles) my own colour "(.*)" in Comic settings and save it$/,
	async ({ page, ctx }, which: Box, code: string) => {
		const comic = comicFrom(ctx);
		await giveOwnColour(page, comic.id, which, code);
		// A valid colour is stored; an invalid one stays on the page with its error.
		if (/^#[0-9A-Fa-f]{6}$/.test(code)) {
			await expect
				.poll(async () => JSON.stringify(await storedComic(page, comic.id)))
				.toContain(code);
		}
	},
);

When(
	/^I turn off my own colour for (captions|speech bubbles) in Comic settings and save it$/,
	async ({ page, ctx }, which: Box) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		await expect(ownColourCheckbox(page, which)).toBeChecked();
		await activate(page, ownColourCheckbox(page, which), 'Space');
		await saveLooks(page);
		await expect
			.poll(async () => JSON.stringify(await storedComic(page, comic.id)))
			.not.toContain('#FFB3C6');
	},
);

Then('I see {string} next to the caption colour', async ({ page }, message: string) => {
	expect(message).toBe(m.invalidColourCode());
	await expect(page.getByText(message, { exact: true })).toBeVisible();
	await expect(colourCodeField(page)).toHaveAccessibleDescription(new RegExp(message));
});
