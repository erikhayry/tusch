// The crop inspector: a stored crop opens over its panel image (REQ-101-1, REQ-472-2).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { makeImage, stored } from '../../panelImages';
import { showCharacter } from './cast';
import { cropFrom, panelAt } from '../references';
import { button, first, inspector, openCast, openCrop, thumb } from '../crops';

// REQ-472-2

When(
	"I open the comic page at 1280 px and activate the first character's thumbnail for panel 1",
	async ({ page, ctx }) => {
		await openCrop(page, ctx);
	},
);

Then(
	'a dialog shows the panel image with the crop marked, the full-body crop, a link to panel 1 and a "Fix crop" button',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const { name } = first(comic);
		const dialog = inspector(page, name, 1);
		await expect(
			dialog.getByRole('img', { name: m.characterPanelImageAlt({ name, number: 1 }) }),
		).toBeVisible();
		await expect(dialog.getByRole('button', { name: m.cropBox() })).toBeVisible();
		await expect(
			dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) }),
		).toBeVisible();
		const link = dialog.getByRole('link', { name: m.goToPanel({ number: 1 }) });
		await expect(link).toHaveAttribute('href', new RegExp(panelAt(comic, 1).id));
		await expect(button(dialog, m.fixCrop())).toBeVisible();
	},
);

Then('Escape closes it and focus is back on the thumbnail', async ({ page, ctx }) => {
	const { name } = first(await stored(page, ctx));
	await page.keyboard.press('Escape');
	await expect(inspector(page, name, 1)).toHaveCount(0);
	await expect(thumb(await showCharacter(page, name), name, 1)).toBeFocused();
});

// REQ-101-1

Then('each character says "No images yet" and shows no crop', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	await openCast(page, ctx);
	for (const { name } of comic.characters) {
		const shown = await showCharacter(page, name);
		await expect(shown).toContainText(m.noImagesYet());
		await expect(shown.locator('img')).toHaveCount(0);
	}
});

When(
	/^I generate (?:an|a new) image for panel 1 and (?:open the comic page again|reload the comic page)$/,
	async ({ page, ctx }) => {
		await makeImage(page, ctx, 1);
		await gotoHydrated(page, ctx.comicUrl!);
	},
);

Then(
	/^each character (?:shows|still shows) one head crop for panel 1(?:, named after the character and the panel, at its own size)?$/,
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await openCast(page, ctx);
		for (const character of comic.characters) {
			const control = thumb(await showCharacter(page, character.name), character.name, 1);
			await expect(control).toHaveCount(1);
			const crop = cropFrom(comic, 1, character)!;
			const image = control.locator('img');
			await expect(image).toHaveAttribute('width', String(crop.head.width));
			await expect(image).toHaveAttribute('height', String(crop.head.height));
		}
	},
);

Then(
	"activating the first character's head crop shows its full-body crop in a dialog",
	async ({ page, ctx }) => {
		const { dialog, name } = await openCrop(page, ctx);
		const full = dialog.getByRole('img', { name: m.characterFullAlt({ name, number: 1 }) });
		await expect(full).toBeVisible();
		expect(await full.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
		await page.keyboard.press('Escape');
	},
);
