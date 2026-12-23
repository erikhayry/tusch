// "Not this character" in the crop inspector (REQ-497).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { castEntry, panelCount, showCharacter, tilesOf } from './cast';
import { cropFrom } from '../references';
import { button, first, inspector, openCrop, openCropIfClosed, thumb } from '../crops';

// REQ-497

When('I press "Not this character" and then "Cancel"', async ({ page, ctx }) => {
	const { dialog } = await openCropIfClosed(page, ctx);
	await activate(page, button(dialog, m.notThisCharacter()));
	const confirm = page.getByRole('alertdialog');
	await expect(confirm).toBeVisible();
	await activate(page, confirm.getByRole('button', { name: m.cancel(), exact: true }));
	await expect(confirm).toHaveCount(0);
});

Then(
	'the dialog still shows the crop and the card still says "Appears in 2 panels"',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const { name } = first(comic);
		const dialog = inspector(page, name, 1);
		await expect(
			dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
		).toBeVisible();
		expect(cropFrom(comic, 1, first(comic))).toBeDefined();
		await page.keyboard.press('Escape');
		await expect(await castEntry(page, name)).toContainText(panelCount(2));
	},
);

When(
	`I say the first character's crop in panel 1 is not them and confirm with "Not this character"`,
	async ({ page, ctx }) => {
		const { dialog } = await openCrop(page, ctx);
		await activate(page, button(dialog, m.notThisCharacter()));
		const confirm = page.getByRole('alertdialog');
		await expect(confirm).toBeVisible();
		await activate(page, confirm.getByRole('button', { name: m.notThisCharacter(), exact: true }));
		await expect(confirm).toHaveCount(0);
		await expect(dialog).toHaveCount(0);
	},
);

/** The first character's card says it is in panel 2 only, with that one thumbnail. */
async function expectOnlyPanel2(page: Page, ctx: Ctx) {
	const { name } = first(await stored(page, ctx));
	await expect(await castEntry(page, name)).toContainText(panelCount(1));
	const shown = await showCharacter(page, name);
	await expect(tilesOf(shown)).toHaveCount(1);
	await expect(thumb(shown, name, 2)).toBeVisible();
}

Then(
	`the dialog closes and the character's card says "Appears in 1 panel" with only the thumbnail for panel 2`,
	async ({ page, ctx }) => {
		const { name } = first(await stored(page, ctx));
		await expect(inspector(page, name, 1)).toHaveCount(0);
		// Its thumbnail is gone, so focus goes to the character's name, never to the page.
		await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
		await expectOnlyPanel2(page, ctx);
	},
);

Then('the change is still there after I reload the page', async ({ page, ctx }) => {
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expectOnlyPanel2(page, ctx);
});

Then(`the character's card says "No images yet"`, async ({ page, ctx }) => {
	const { name } = first(await stored(page, ctx));
	await expect(await showCharacter(page, name)).toContainText(m.noImagesYet());
});

Then("the character's lines in that panel show no head image", async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	const lines = new WorkspacePage(page).inspector
		.getByRole('listitem')
		.filter({ hasText: first(comic).name });
	await expect(lines.first()).toBeVisible();
	await expect(lines.locator('img')).toHaveCount(0);
});
