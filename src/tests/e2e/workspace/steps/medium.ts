// The editor between a phone and about 80em (#811): the side panels over the canvas.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { canvas, canvasPanel, selectOnCanvas } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { leftPanel, pressSidePanelToggle, sidePanelToggle } from '../tabs';
import { bottomBar } from '../toolbar';

const MEDIUM = { width: 900, height: 800 };

const boxOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
};

async function openMedium(page: Page, ctx: Ctx) {
	await page.setViewportSize(MEDIUM);
	await gotoHydrated(page, ctx.comicUrl!);
	await expect(canvas(page)).toBeVisible();
	await expect(sidePanelToggle(page, m.showSidePanels)).toBeVisible();
}

Then(
	'the canvas fills the window under the title bar, with "Show side panels", "Read", "Export" and the bottom bar',
	async ({ page }) => {
		const main = page.getByRole('main');
		for (const name of [m.read(), m.export()]) {
			await expect(
				main.getByRole(name === m.read() ? 'link' : 'button', { name, exact: true }),
			).toBeVisible();
		}
		await expect(sidePanelToggle(page, m.showSidePanels)).toBeVisible();
		await expect(leftPanel(page)).toBeHidden();
		await expect(new WorkspacePage(page).inspector).toBeHidden();
		// The canvas is about as wide as the window, between the title bar and the bottom bar.
		const area = await boxOf(canvas(page));
		const read = await boxOf(main.getByRole('link', { name: m.read(), exact: true }));
		const bar = await boxOf(bottomBar(page));
		expect(area.width).toBeGreaterThan(MEDIUM.width * 0.9);
		expect(area.y).toBeGreaterThan(read.y + read.height);
		expect(area.y + area.height).toBeLessThanOrEqual(bar.y + 1);
	},
);

When(
	'I open its comic page on a {int} px wide screen and press "Show side panels"',
	async ({ page, ctx }, width: number) => {
		expect(width).toBe(MEDIUM.width);
		await openMedium(page, ctx);
		await pressSidePanelToggle(page, m.showSidePanels);
	},
);

Then('both side panels open over the canvas, with focus in the left one', async ({ page }) => {
	const left = leftPanel(page);
	const right = new WorkspacePage(page).inspector;
	await expect(left).toBeVisible();
	await expect(right).toBeVisible();
	await expect(left).toBeFocused();
	// Over the canvas: it keeps its width, and the panels lie on its two ends.
	const area = await boxOf(canvas(page));
	expect(area.width).toBeGreaterThan(MEDIUM.width * 0.9);
	const leftBox = await boxOf(left);
	const rightBox = await boxOf(right);
	expect(leftBox.x).toBeLessThan(area.x + area.width / 2);
	expect(rightBox.x).toBeGreaterThan(area.x + area.width / 2);
	await expect(sidePanelToggle(page, m.hideSidePanels)).toBeVisible();
});

Then('they close and focus is back on "Show side panels"', async ({ page }) => {
	await expect(leftPanel(page)).toBeHidden();
	await expect(new WorkspacePage(page).inspector).toBeHidden();
	await expect(sidePanelToggle(page, m.showSidePanels)).toBeFocused();
});

When(
	'I select panel {int} on the canvas on a {int} px wide screen',
	async ({ page, ctx }, number: number, width: number) => {
		expect(width).toBe(MEDIUM.width);
		await openMedium(page, ctx);
		await selectOnCanvas(page, number);
	},
);

Then(
	"the right panel opens over the canvas with panel 1's settings, and panel 1 stays in view",
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.inspector).toBeVisible();
		await expect(workspace.position(1)).toBeVisible();
		await expect(leftPanel(page)).toBeHidden();
		const area = await boxOf(canvas(page));
		expect(area.width).toBeGreaterThan(MEDIUM.width * 0.9);
		// Panel 1 is in view beside the right panel, not under it.
		await expect(async () => {
			const panel = await boxOf(canvasPanel(page, 1));
			const right = await boxOf(workspace.inspector);
			expect(panel.x).toBeGreaterThanOrEqual(area.x - 1);
			expect(panel.x + panel.width).toBeLessThanOrEqual(right.x + 1);
		}).toPass();
	},
);

// REQ-997-1

Then(
	"the right panel takes about {int} % of the editor's width",
	async ({ page }, share: number) => {
		const right = await boxOf(new WorkspacePage(page).inspector);
		const area = await boxOf(canvas(page));
		expect(Math.abs((right.width / area.width) * 100 - share)).toBeLessThan(3);
		// At the canvas's far end, and inside the window.
		expect(Math.round(right.x + right.width)).toBe(Math.round(area.x + area.width));
	},
);
