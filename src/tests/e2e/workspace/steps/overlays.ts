// What sets an overlay apart from the comic under it (#993).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { pressAt } from '../../pointer';
import { UPRIGHT } from '../../safeArea';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { canvasPanel, selectOnCanvas } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { leftPanel, PANELS_OR_PAGES, pickTab } from '../tabs';

const MEDIUM = { width: 900, height: 800 };

async function openPanelAt(page: Page, ctx: Ctx, size: { width: number; height: number }) {
	await page.setViewportSize(size);
	await gotoHydrated(page, ctx.comicUrl!);
	await selectOnCanvas(page, 1);
}

const OVERLAYS: Record<string, (page: Page, ctx: Ctx) => Promise<unknown>> = {
	'Settings over the comic': async (page) => {
		await activate(page, leftPanel(page).getByRole('link', { name: m.settings(), exact: true }));
		await expect(new SettingsPage(page).keyGroup).toBeVisible();
	},
	'the Pages list on a phone': async (page, ctx) => {
		await page.setViewportSize(UPRIGHT.viewport);
		await gotoHydrated(page, ctx.comicUrl!);
		await pickTab(page, PANELS_OR_PAGES);
	},
	'the Redraw box of panel 1': async (page) => {
		const workspace = new WorkspacePage(page);
		await workspace.openPanel(1);
		await activate(page, workspace.generate);
		await expect(workspace.box).toBeVisible();
	},
	"panel 1's settings on a 900 px wide screen": async (page, ctx) => {
		await openPanelAt(page, ctx, MEDIUM);
		await expect(new WorkspacePage(page).inspector).toBeVisible();
	},
	'panel 1 on a phone': (page, ctx) => openPanelAt(page, ctx, UPRIGHT.viewport),
};

/** Where the screen is dimmed and by how much: the first spot whose top element is see-through black. */
const dimmed = (page: Page) =>
	page.evaluate(() => {
		const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
		for (let y = 8; y < innerHeight; y += 24) {
			for (let x = 8; x < innerWidth; x += 24) {
				const top = document.elementFromPoint(x, y);
				if (!top || !canvas) {
					continue;
				}
				canvas.clearRect(0, 0, 1, 1);
				canvas.fillStyle = getComputedStyle(top).backgroundColor;
				canvas.fillRect(0, 0, 1, 1);
				const [red = 0, green = 0, blue = 0, alpha = 0] = canvas.getImageData(0, 0, 1, 1).data;
				if (red + green + blue === 0 && alpha > 0 && alpha < 255) {
					return { x, y, percent: Math.round((alpha / 255) * 100) };
				}
			}
		}
		return null;
	});

When(
	/^I open (Settings over the comic|the Pages list on a phone|the Redraw box of panel 1|panel 1's settings on a 900 px wide screen|panel 1 on a phone)$/,
	async ({ page, ctx }, overlay: string) => {
		await OVERLAYS[overlay]!(page, ctx);
	},
);

Then('what is behind it is dimmed by at least {int} %', async ({ page }, percent: number) => {
	await expect.poll(async () => (await dimmed(page))?.percent ?? 0).toBeGreaterThanOrEqual(percent);
});

When('I press the dimmed area', async ({ page }) => {
	const spot = await dimmed(page);
	expect(spot).not.toBeNull();
	await pressAt(page, spot!);
});

Then('the Redraw box closes, and nothing is drawn', async ({ page }) => {
	await expect(new WorkspacePage(page).box).toHaveCount(0);
	expect(await dimmed(page)).toBeNull();
	await expect(activityCard(page, 'panel', 'running')).toHaveCount(0);
});

Then('the right panel closes, and focus is on panel 1', async ({ page }) => {
	await expect(new WorkspacePage(page).inspector).toBeHidden();
	await expect(canvasPanel(page, 1)).toBeFocused();
	expect(await dimmed(page)).toBeNull();
});

Then('its sheet has a handle and a shadow above it, and nothing is dimmed', async ({ page }) => {
	const sheet = new WorkspacePage(page).inspector.getByRole('dialog');
	await expect(sheet).toBeVisible();
	const edge = await sheet.evaluate((element) => {
		const handle = getComputedStyle(element, '::before');
		return {
			handle: [Number.parseFloat(handle.inlineSize), Number.parseFloat(handle.blockSize)],
			shadow: getComputedStyle(element).boxShadow,
		};
	});
	expect(edge.handle).toEqual([32, 4]);
	// Upwards, over the comic.
	expect(edge.shadow).toMatch(/ 0px -\d+px \d+px/);
	expect(await dimmed(page)).toBeNull();
});
