// Changes this browser can't keep (#1077): each says so and leaves the comic as it was. The
// steps for the changes themselves don't wait for a write once "this browser can't save any
// more" (`ctx.cannotSave`).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { openPanel, stored } from '../../panelImages';
import { pngFile } from '../../pictures';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';
import { openWide, selectOnCanvas } from '../canvas';
import { PanelTextPart } from './panelText';

When("I change panel 1's first caption to {string}", async ({ page, ctx }, text: string) => {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, 1);
	const part = new PanelTextPart(page);
	await activate(page, part.button('caption', 'edit', 1));
	const field = part.region.getByLabel(m.captionNumber({ number: 1 }), { exact: true });
	await expect(field).toBeFocused();
	await typeInto(page, field, text);
	await page.keyboard.press('Enter');
});

When('I change "Title" in Cover and settings to {string}', async ({ page, ctx }, title: string) => {
	await openWide(page, ctx.comicUrl!);
	await new WorkspacePage(page).rename(title);
});

When('I upload my own picture for panel 1', async ({ page, ctx }) => {
	const workspace = await openPanel(page, ctx, 1);
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	await workspace.chooseFile(workspace.upload, await pngFile(page, 64, 48));
});

Then(
	'panel 1 still has its generated image, and no image file is left behind',
	async ({ page, ctx }) => {
		const panel = (await stored(page, ctx)).panels[0];
		expect(panel?.image).toEqual(ctx.panelBefore?.image);
		expect(await storedFiles(page)).toEqual(ctx.keptStored?.files);
	},
);
