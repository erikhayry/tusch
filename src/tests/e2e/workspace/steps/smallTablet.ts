// The editor at every width, an upright iPad mini's too (#1098).
import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then } from '../../bdd';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasCover, canvasPanel } from '../canvas';

/** The middle of `target` shows `target` itself, not a box laid over it. */
async function expectUncovered(target: Locator) {
	await expect(target).toBeVisible();
	await target.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'center' }));
	await expect(async () => {
		const reached = await target.evaluate((el) => {
			const box = el.getBoundingClientRect();
			const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
			return top !== null && el.contains(top);
		});
		expect(reached).toBe(true);
	}).toPass();
}

Then('the cover and the panels are in sight, with nothing over them', async ({ page }) => {
	await expectUncovered(canvasCover(page));
	const panels = canvas(page).getByRole('link', {
		name: new RegExp(`^${m.panelNumber({ number: 0 }).replace('0', '\\d+')}$`),
	});
	const count = await panels.count();
	expect(count).toBeGreaterThan(0);
	for (let at = 0; at < count; at++) {
		await expectUncovered(panels.nth(at));
	}
});

Then('its settings open', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	// A sheet on a phone, the right panel from 48em: either way panel 1's own Draw is in reach.
	await expect(workspace.generate).toBeVisible();
	await expect(canvasPanel(page, 1)).toHaveAttribute('aria-current', 'true');
});
