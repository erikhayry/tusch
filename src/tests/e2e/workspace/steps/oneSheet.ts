// One sheet at a time in the editor on a phone (#1099).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then } from '../../bdd';
import { activate } from '../../keyboard';
import { canvas, canvasCover, canvasPanel } from '../canvas';
import { openOnPhone, panelSheet } from '../phone';
import { WorkspacePage } from '../pages/workspacePage';

Given('I open its comic page on a 390 px wide phone', async ({ page, ctx }) => {
	await openOnPhone(page, ctx);
});

Given('I open panel 2 and close its sheet', async ({ page }) => {
	await activate(page, canvasPanel(page, 2));
	await expect(panelSheet(page)).toBeVisible();
	await activate(page, panelSheet(page).getByRole('button', { name: m.close(), exact: true }));
	await expect(panelSheet(page)).toHaveCount(0);
});

Given('I open the cover', async ({ page }) => {
	await activate(page, canvasCover(page));
	await expect(new WorkspacePage(page).details).toBeVisible();
});

Then(`panel 2's sheet is open and "Cover and settings" is closed`, async ({ page }) => {
	await expect(new WorkspacePage(page).position(2)).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(1);
	await expect(page.getByRole('dialog', { name: m.coverAndSettings() })).toHaveCount(0);
});

Then('I see the comic, with no sheet open', async ({ page }) => {
	await expect(canvas(page)).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});
