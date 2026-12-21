// The editor's bottom bar, the Export menu's line and hiding the side panels (#795).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { openPanel } from '../../panelImages';
import { panelDialog } from '../../writtenComic';
import { WorkspacePage } from '../pages/workspacePage';
import { pressSidePanelToggle, sidePanelToggle } from '../tabs';
import { bottomBar, inBar, pressInBar } from '../toolbar';

// The two side panels: the left one's tabs and the right one, named Inspector.
const leftTabs = (page: Page) => page.getByRole('tablist', { name: m.workspaceTabs() });
const rightPanel = (page: Page) => page.getByRole('region', { name: m.inspector() });

// REQ-795-2

When('I select panel {int}', async ({ page, ctx }, number: number) => {
	await openPanel(page, ctx, number);
});

Then(
	'the bottom bar offers {string} and {string}',
	async ({ page }, action: string, add: string) => {
		expect([m.draw(), m.redraw()]).toContain(action);
		expect(add).toBe(m.addPanel());
		await expect(inBar(page, action)).toBeVisible();
		await expect(inBar(page, add)).toBeVisible();
	},
);

// The bar's Draw or Redraw opens the Redraw box (#802).
Then('panel 1\'s box opens, with focus in "What should change?"', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.box).toBeVisible();
	await expect(workspace.instructions).toBeFocused();
});

// REQ-795-3

When(
	'I select panel {int} and press "Add panel" in the bottom bar',
	async ({ page, ctx }, number: number) => {
		await openPanel(page, ctx, number);
		await pressInBar(page, inBar(page, m.addPanel()));
	},
);

Then(
	'the "Add panel" popup opens for a panel after panel {int}',
	async ({ page }, number: number) => {
		const dialog = panelDialog(page, m.addPanelAfter({ number }));
		await expect(dialog).toBeVisible();
		// A written comic asks what happens; the others what the AI should write.
		await expect(
			dialog
				.getByLabel(m.whatHappens(), { exact: true })
				.or(dialog.getByLabel(m.addPanelInstruction(), { exact: true })),
		).toBeFocused();
	},
);

// REQ-795-4

When(
	'I open its first panel on a 1280 px wide screen and press "Hide side panels" at the top of the left panel',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: 800 });
		await openPanel(page, ctx, 1);
		await pressSidePanelToggle(page, m.hideSidePanels);
	},
);

Then(
	'only the title with "Show side panels" beside it, "Library", "Read", "Export" and the bottom bar stay around the stage',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toBeVisible();
		// Beside the title, and no longer in the bottom bar (#900).
		const show = sidePanelToggle(page, m.showSidePanels);
		await expect(show).toBeVisible();
		await expect(inBar(page, m.showSidePanels())).toHaveCount(0);
		const [title, toggle] = [await workspace.title.boundingBox(), await show.boundingBox()];
		expect(Math.abs((title?.y ?? 0) - (toggle?.y ?? 99_999))).toBeLessThan(60);
		await expect(page.getByRole('link', { name: m.library(), exact: true })).toBeVisible();
		await expect(workspace.read).toBeVisible();
		await expect(page.getByRole('button', { name: m.export(), exact: true })).toBeVisible();
		await expect(bottomBar(page)).toBeVisible();
		await expect(leftTabs(page)).toBeHidden();
		await expect(rightPanel(page)).toBeHidden();
		await expect(page.getByRole('link', { name: m.settings(), exact: true })).toBeHidden();
	},
);

Then('the side panels are still hidden', async ({ page }) => {
	await expect(bottomBar(page)).toBeVisible();
	await expect(sidePanelToggle(page, m.showSidePanels)).toBeVisible();
	await expect(leftTabs(page)).toBeHidden();
	await expect(rightPanel(page)).toBeHidden();
});

Then('both side panels show again, with focus on "Hide side panels"', async ({ page }) => {
	await expect(leftTabs(page)).toBeVisible();
	await expect(rightPanel(page)).toBeVisible();
	await expect(sidePanelToggle(page, m.hideSidePanels)).toBeFocused();
});
