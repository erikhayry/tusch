// Editing a character's look on the Cast tab (#697).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo, typeInto } from '../../keyboard';
import { stored } from '../../panelImages';
import { castTab } from './cast';

type Character = Comic['characters'][number];

/** A character's card on the Cast tab, by its name. */
const cardOf = async (page: Page, name: string) =>
	(await castTab(page))
		.getByRole('listitem')
		.filter({ has: page.getByRole('heading', { name, exact: true }) });

const editButton = (page: Page, name: string) =>
	page.getByRole('button', { name: m.editLookOf({ name }), exact: true });
const dialogOf = (page: Page) => page.getByRole('dialog');

/** The first character of the comic as stored, kept in `ctx` for later steps. */
async function firstCharacter(page: Page, ctx: Ctx): Promise<Character> {
	const [first] = (await stored(page, ctx)).characters;
	expect(first).toBeDefined();
	return first!;
}

/** Opens a character's Edit look dialog by keyboard and returns it. */
async function openEdit(page: Page, name: string) {
	await cardOf(page, name);
	await activate(page, editButton(page, name));
	const dialog = dialogOf(page);
	await expect(dialog).toBeVisible();
	return dialog;
}

/** Saves the dialog with its Save look button. */
async function save(page: Page) {
	await activate(page, dialogOf(page).getByRole('button', { name: m.saveLook(), exact: true }));
}

/** Replaces the text of a field in the dialog, by keyboard. */
async function retype(page: Page, label: string, text: string) {
	const field = dialogOf(page).getByLabel(label, { exact: true });
	await tabTo(page, field);
	await page.keyboard.press('ControlOrMeta+A');
	await page.keyboard.press('Delete');
	if (text !== '') {
		await typeInto(page, field, text);
	}
}

async function editHair(page: Page, ctx: Ctx, hair: string) {
	const character = await firstCharacter(page, ctx);
	ctx.typed = hair;
	await openEdit(page, character.name);
	await retype(page, m.lookHair(), hair);
	await save(page);
	await expect(dialogOf(page)).toHaveCount(0);
}

/** The hair a character's card shows, from its look's "Hair" row. */
const hairOn = async (page: Page, name: string) =>
	(await cardOf(page, name))
		.getByRole('term')
		.filter({ hasText: m.lookHair() })
		.locator('xpath=following-sibling::dd[1]');

When(
	"I edit the first character's look on the Cast tab, with {string} as its hair",
	async ({ page, ctx }, hair: string) => {
		await editHair(page, ctx, hair);
	},
);

Given(
	"I edited the first character's look on the Cast tab, with {string} as its hair",
	async ({ page, ctx }, hair: string) => {
		await editHair(page, ctx, hair);
	},
);

Then(
	'the Cast card shows {string} as its hair, and says the look is saved',
	async ({ page, ctx }, hair: string) => {
		const { name } = await firstCharacter(page, ctx);
		await expect(await hairOn(page, name)).toHaveText(hair);
		await expect(
			(await cardOf(page, name)).getByRole('status').filter({ hasText: m.lookSaved({ name }) }),
		).toBeVisible();
		await expect(editButton(page, name)).toBeFocused();
	},
);

Then('it still shows {string} as its hair after a reload', async ({ page, ctx }, hair: string) => {
	const { name } = await firstCharacter(page, ctx);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(await hairOn(page, name)).toHaveText(hair);
	expect((await firstCharacter(page, ctx)).description?.facialFeatures.hairStyleAndColor).toBe(
		hair,
	);
});

Then(
	"the AI gets that character's description with {string} as its hair",
	async ({ page, ctx }, hair: string) => {
		const { id } = await firstCharacter(page, ctx);
		const body = JSON.parse(ctx.requests?.bodies.at(-1) ?? '{}') as {
			characters?: Character[];
		};
		const sent = (body.characters ?? []).find((character) => character.id === id);
		expect(sent?.description?.facialFeatures.hairStyleAndColor).toBe(hair);
		// Its summary is written from the new look, so the old hair isn't sent with it.
		expect(sent?.description?.masterVisualPrompt).toContain(hair);
	},
);

When("I edit Mira's look on the Cast tab to {string}", async ({ page, ctx }, look: string) => {
	// Setting up the AI left the page on Settings.
	await gotoHydrated(page, ctx.comicUrl!);
	await openEdit(page, 'Mira');
	await retype(page, m.characterLook(), look);
	await save(page);
	await expect(dialogOf(page)).toHaveCount(0);
});

Then('the Cast card shows {string}', async ({ page }, look: string) => {
	await expect((await cardOf(page, 'Mira')).getByText(look, { exact: true })).toBeVisible();
});

Then('it still shows {string} after a reload', async ({ page, ctx }, look: string) => {
	await gotoHydrated(page, ctx.comicUrl!);
	await expect((await cardOf(page, 'Mira')).getByText(look, { exact: true })).toBeVisible();
	expect((await stored(page, ctx)).characters.find(({ name }) => name === 'Mira')?.look).toBe(look);
});

When("I empty the first character's hair in its look and save", async ({ page, ctx }) => {
	const character = await firstCharacter(page, ctx);
	ctx.typed = character.description?.facialFeatures.hairStyleAndColor ?? '';
	await openEdit(page, character.name);
	await retype(page, m.lookHair(), '');
	await save(page);
});

Then('"Hair" says "Fill this in" and the look is not changed', async ({ page, ctx }) => {
	const field = dialogOf(page).getByLabel(m.lookHair(), { exact: true });
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(field).toHaveAccessibleDescription(m.lookPartMissing());
	expect((await firstCharacter(page, ctx)).description?.facialFeatures.hairStyleAndColor).toBe(
		ctx.typed,
	);
});

When('I cancel the dialog', async ({ page }) => {
	await activate(page, dialogOf(page).getByRole('button', { name: m.cancel(), exact: true }));
	await expect(dialogOf(page)).toHaveCount(0);
});

Then(
	'focus is back on that character\'s "Edit look" and its hair is as before',
	async ({ page, ctx }) => {
		const { name } = await firstCharacter(page, ctx);
		await expect(editButton(page, name)).toBeFocused();
		await expect(await hairOn(page, name)).toHaveText(ctx.typed!);
	},
);
