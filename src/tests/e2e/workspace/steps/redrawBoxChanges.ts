// The image's versions, removing and Restore previous in the Redraw box, and the cover's own
// box (#803).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { boxButton, coverOf, expectFocusNamed } from '../../covers';
import { activate, typeInto } from '../../keyboard';
import { filesOf, makeImage, openPanel, panelFiles, stored } from '../../panelImages';
import { control } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';
import { canvasCover, openWide } from '../canvas';
import { inBar, pressInBar } from '../toolbar';

Given('I generated an image for panel 1 twice', async ({ page, ctx }) => {
	await makeImage(page, ctx, 1);
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	await makeImage(page, ctx, 1);
});

/** Opens panel 1 and its Redraw box. */
async function openRedraw(page: Page, ctx: Ctx) {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.openBox();
	return workspace;
}

When('I open Redraw on panel 1', async ({ page, ctx }) => {
	await openRedraw(page, ctx);
});

When('I press it', async ({ page, ctx }) => {
	const create = new WorkspacePage(page).createVariant;
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	await activate(page, create);
});

Then('panel 1 has both versions', async ({ page, ctx }) => {
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.image, { timeout: 30_000 })
		.toMatchObject({ portrait: expect.anything(), landscape: expect.anything() });
});

When(
	'I open Redraw on panel 1 and remove the landscape image and confirm',
	async ({ page, ctx }) => {
		const workspace = await openPanel(page, ctx, 1);
		// "Remove this version" removes the version the stage shows.
		await workspace.pickVariant(m.variantTabLandscape());
		await workspace.removeShownVersion();
	},
);

Then('panel 1 keeps its portrait image only', async ({ page, ctx }) => {
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.image?.landscape)
		.toBeUndefined();
	expect((await stored(page, ctx)).panels[0]?.image?.portrait).toBeDefined();
});

When('I open Redraw on panel 1 and press "Remove image" and confirm', async ({ page, ctx }) => {
	const workspace = await openRedraw(page, ctx);
	await workspace.removeWholeImage();
});

Then('panel 1 has no image, and focus is on "Draw"', async ({ page, ctx }) => {
	await expect.poll(async () => (await stored(page, ctx)).panels[0]?.image).toBeUndefined();
	await expectFocusNamed(page, m.draw());
});

When('I open Redraw on panel 1 and press "Restore previous"', async ({ page, ctx }) => {
	const workspace = await openRedraw(page, ctx);
	await activate(page, workspace.restore);
});

Then('panel 1 shows its earlier image, and focus is on "Redraw"', async ({ page, ctx }) => {
	await expect.poll(() => panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
	await expect(new WorkspacePage(page).image).toBeVisible();
	await expectFocusNamed(page, m.redraw());
});

When('I select the cover and press "Redraw" in the bottom bar', async ({ page, ctx }) => {
	await openWide(page, ctx.comicUrl!);
	await activate(page, canvasCover(page));
	await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
	await pressInBar(page, inBar(page, m.redraw()));
});

Then(
	'a "Redraw cover" box opens with "What should change?", "Redraw current" switched on, "Upload", "Remove image" and a "Redraw" button',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		const box = page.getByRole('dialog', { name: m.redrawCover(), exact: true });
		await expect(box).toBeVisible();
		await expect(workspace.instructions).toBeFocused();
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
		for (const name of [m.uploadImage(), m.removeImage()]) {
			await expect(box.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(workspace.send).toHaveText(m.redraw());
	},
);

When('I redraw it with the instruction {string}', async ({ page, ctx }, text: string) => {
	const workspace = new WorkspacePage(page);
	ctx.before = await stored(page, ctx);
	ctx.requests = await control(page, 'coverImage');
	await typeInto(page, workspace.instructions, text);
	await activate(page, workspace.send);
});

Then(
	'the cover shows the new image, and the box offers "Restore previous"',
	async ({ page, ctx }) => {
		const before = filesOf((ctx.before as { cover?: Parameters<typeof filesOf>[0] }).cover);
		await expect
			.poll(async () => filesOf(await coverOf(page, ctx)), { timeout: 30_000 })
			.not.toEqual(before);
		await expect(canvasCover(page).locator('img')).toBeVisible();
		await expect(await boxButton(page, m.restorePrevious())).toBeVisible();
	},
);
