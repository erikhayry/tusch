// The Draw box on a Portrait tab with no portrait (#1059).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { openPanel, VARIANT_TABS } from '../../panelImages';
import { activate } from '../../keyboard';
import { outsideBox, WorkspacePage } from '../pages/workspacePage';

When('I open panel 1 and choose "Portrait"', async ({ page, ctx }) => {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.pickVariant(VARIANT_TABS.portrait());
});

When('I press "Draw" under the picture', async ({ page }) => {
	const draw = new WorkspacePage(page).stage
		.getByRole('button', { name: m.draw(), exact: true })
		.and(outsideBox(page));
	await expect(draw).toBeVisible();
	await activate(page, draw);
});

Then('the box is titled "Draw panel 1" and its button says "Draw"', async ({ page }) => {
	const { box } = new WorkspacePage(page);
	await expect(
		box.getByRole('heading', { name: m.drawPanel({ number: 1 }), exact: true }),
	).toBeVisible();
	await expect(box.getByRole('button', { name: m.draw(), exact: true })).toBeVisible();
});
