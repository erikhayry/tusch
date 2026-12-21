// Adding a panel from the bottom bar (#805): the add box opens beside the page the new panel
// goes on, and the selection says where it goes.
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { openComic, stored } from '../../panelImages';
import { canvas, canvasPage, canvasPanel, openWide } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { inBar } from '../toolbar';
import { addPanel } from './panels';

/** Whether two boxes on the screen overlap. */
const overlaps = (
	a: { x: number; y: number; width: number; height: number },
	b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

Then(
	/^I see the "([^"]*)" box beside panel 1's page, with the field "([^"]*)", an "([^"]*)" button and a "([^"]*)" button$/,
	async ({ page }, name: string, field: string, add: string, cancel: string) => {
		const box = page.getByRole('dialog', { name, exact: true });
		await expect(box).toBeVisible();
		await expect(box.getByLabel(field, { exact: true })).toBeFocused();
		await expect(box.getByRole('button', { name: add, exact: true })).toBeVisible();
		await expect(box.getByRole('button', { name: cancel, exact: true })).toBeVisible();
		// Beside the page, on either side, leaving its panel in view.
		const [shown, sheet, panel] = [
			await box.boundingBox(),
			await canvasPage(page, 1).boundingBox(),
			await canvasPanel(page, 1).boundingBox(),
		];
		expect(shown && panel && !overlaps(shown, panel)).toBe(true);
		expect(
			shown && sheet && (shown.x + shown.width <= sheet.x || shown.x >= sheet.x + sheet.width),
		).toBe(true);
	},
);

When('I select the cover and add a panel from the bottom bar', async ({ page, ctx }) => {
	await openWide(page, ctx.comicUrl!);
	await addPanel(page, ctx, m.addPanelBefore({ number: 1 }), '');
});

Then(
	'the canvas says "No panels yet." and the bottom bar offers "Add panel"',
	async ({ page, ctx }) => {
		await openComic(page, ctx);
		await expect(canvas(page).getByText(m.noPanelsYet(), { exact: true })).toBeVisible();
		await expect(inBar(page, m.addPanel())).toBeVisible();
	},
);

Then(
	'the new panel shows on page 1, and "No panels yet." is gone, also after a reload',
	async ({ page, ctx }) => {
		for (const reload of [false, true]) {
			if (reload) {
				await gotoHydrated(page, page.url());
			}
			await expect(
				canvasPage(page, 1).getByRole('link', { name: m.panelNumber({ number: 1 }) }),
			).toBeVisible();
			await expect(new WorkspacePage(page).panels).toHaveCount(1);
			await expect(page.getByText(m.noPanelsYet(), { exact: true })).toHaveCount(0);
		}
		expect((await stored(page, ctx)).panels).toHaveLength(1);
	},
);
