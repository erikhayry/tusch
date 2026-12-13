import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import {
	addCharacter,
	addCharacterButton,
	addCharacterDialog,
	characterLook,
	characterName,
	openAddCharacter,
	writeComic,
} from '../../../../../../tests/e2e/writtenComic';

const characterList = (page: Page) => page.getByRole('list', { name: m.characters(), exact: true });
const cancelButton = (page: Page) =>
	addCharacterDialog(page).getByRole('button', { name: m.cancel(), exact: true });

Given('I wrote a comic myself titled {string}', async ({ page, ctx }, title: string) => {
	ctx.comic = await storedComic(page, await writeComic(page, title));
});

Given(
	'I wrote a comic myself titled {string} and added {string} who looks {string}',
	async ({ page, ctx }, title: string, name: string, look: string) => {
		ctx.comic = await storedComic(page, await writeComic(page, title));
		// What the AI is given for the cover, to read it back in the Then step.
		page.on('request', (request) => {
			if (request.method() === 'POST' && request.url().includes('?/create-cover-image')) {
				ctx.coverRequest = request.postData() ?? '';
			}
		});
		await addCharacter(page, name, look);
		await expect(addCharacterDialog(page)).toBeHidden();
		await expect(characterList(page).getByText(name, { exact: true })).toBeVisible();
	},
);

When(
	'I press "Add character" and add {string} who looks {string}',
	async ({ page }, name: string, look: string) => {
		await addCharacter(page, name, look);
	},
);

Then(
	'the dialog closes and the Characters card shows {string} with {string} and {string}',
	async ({ page }, name: string, look: string, noImages: string) => {
		expect(noImages).toBe(m.characterNoImages());
		await expect(addCharacterDialog(page)).toBeHidden();
		const card = characterList(page).getByRole('listitem').filter({ hasText: name });
		await expect(card.getByText(look, { exact: true })).toBeVisible();
		await expect(card.getByText(noImages, { exact: true })).toBeVisible();
	},
);

Then('she is still there after I reload the page', async ({ page, ctx }) => {
	await gotoHydrated(page, page.url());
	const [character] = (await storedComic(page, comicFrom(ctx).id)).characters;
	expect(character?.name).toBe('Mira');
	await expect(characterList(page).getByText('Mira', { exact: true })).toBeVisible();
});

When(
	'I press "Add character" and add one with an empty name and an empty look',
	async ({ page }) => {
		await openAddCharacter(page);
		// Skip the browser's own validation so the app's check is what answers.
		await addCharacterDialog(page)
			.locator('form')
			.evaluate((form) => {
				form.setAttribute('novalidate', '');
			});
		await typeInto(page, characterName(page), '');
		await typeInto(page, characterLook(page), '');
		await activate(
			page,
			addCharacterDialog(page).getByRole('button', { name: m.addCharacter(), exact: true }),
		);
	},
);

Then(
	'"Name" says "Enter a name", "Look" says "Describe how they look" and no character is added',
	async ({ page, ctx }) => {
		await expect(characterName(page)).toHaveAccessibleDescription(
			new RegExp(m.characterNameRequired()),
		);
		await expect(characterLook(page)).toHaveAccessibleDescription(
			new RegExp(m.characterLookRequired()),
		);
		await expect(characterLook(page)).toHaveAccessibleDescription(
			new RegExp(m.characterLookHint()),
		);
		await expect(addCharacterDialog(page)).toBeVisible();
		expect((await storedComic(page, comicFrom(ctx).id)).characters).toEqual([]);
	},
);

When(
	'I press "Add character", type {string} and press "Cancel", then do the same and press Escape',
	async ({ page, ctx }, name: string) => {
		ctx.dialogRounds = [];
		for (const close of ['cancel', 'escape'] as const) {
			await openAddCharacter(page);
			await typeInto(page, characterName(page), name);
			if (close === 'cancel') {
				await activate(page, cancelButton(page));
			} else {
				await page.keyboard.press('Escape');
			}
			const closed = await expect(addCharacterDialog(page))
				.toBeHidden()
				.then(
					() => true,
					() => false,
				);
			const focusBack = await expect(addCharacterButton(page))
				.toBeFocused({ timeout: 2000 })
				.then(
					() => true,
					() => false,
				);
			ctx.dialogRounds.push({ closed, focusBack });
		}
	},
);

Then(
	'the dialog closes each time, focus is back on "Add character" and the comic has no characters',
	async ({ page, ctx }) => {
		expect(ctx.dialogRounds).toEqual([
			{ closed: true, focusBack: true },
			{ closed: true, focusBack: true },
		]);
		expect((await storedComic(page, comicFrom(ctx).id)).characters).toEqual([]);
	},
);

Then('the cover shows', async ({ page, ctx }) => {
	ctx.release?.();
	await expect(page.getByRole('img', { name: /./, exact: false }).first()).toBeVisible();
	await expect.poll(async () => (await storedComic(page, comicFrom(ctx).id)).cover).toBeTruthy();
});

Then("the AI was given Mira's look exactly as I wrote it", async ({ ctx }) => {
	const body = ctx.coverRequest ?? '';
	const sent = [body, ...new URLSearchParams(body).values()].join('\n');
	expect(sent).toContain('Tall woman in her 40s, red coat, grey bob');
});

Then('there is no "Add character" button', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(addCharacterButton(page)).toHaveCount(0);
});
