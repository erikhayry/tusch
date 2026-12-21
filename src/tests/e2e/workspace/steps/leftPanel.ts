// The left panel's header, tabs and foot (#900).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { storedComic } from '../../storage';
import { gotoHydrated } from '../../gotoHydrated';
import { tabTo } from '../../keyboard';
import { WorkspacePage } from '../pages/workspacePage';
import { leftPanel } from '../tabs';
import { castRow, castTab } from './cast';

// Both are new messages: the text is here until they exist as `m.savedInBrowser` and the kind
// label's key is deleted.
const SAVED_IN_BROWSER = 'Saved in this browser';
const GENERATED = 'Generated';

const boxOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
};

const libraryLink = (page: Page) => page.getByRole('link', { name: m.library(), exact: true });
const tabsOf = (page: Page) => page.getByRole('tablist', { name: m.workspaceTabs(), exact: true });
const settingsLink = (page: Page) => page.getByRole('link', { name: m.settings(), exact: true });

// REQ-900-1

Then(
	'the top of the left panel has "Library", the comic\'s title, "Saved in this browser" and "Hide side panels"',
	async ({ page, ctx }) => {
		const { title } = await storedComic(page, ctx.comicUrl!);
		const left = await boxOf(leftPanel(page));
		const tabs = await boxOf(tabsOf(page));
		// Found by place, not by parent: the header may sit above the panel's tabs in the page.
		const items = [
			libraryLink(page),
			page.getByRole('heading', { level: 1, name: title, exact: true }),
			page.getByText(SAVED_IN_BROWSER, { exact: true }),
			page.getByRole('button', { name: m.hideSidePanels(), exact: true }),
		];
		for (const item of items) {
			await expect(item).toBeVisible();
			// Over the Pages and Cast tabs, in the left panel's column: its header.
			const box = await boxOf(item);
			expect(box.y + box.height).toBeLessThanOrEqual(tabs.y + 1);
			expect(box.x).toBeGreaterThanOrEqual(left.x - 1);
			expect(box.x + box.width).toBeLessThanOrEqual(left.x + left.width + 1);
		}
		// Compact: the whole header is no taller than a few rows.
		const first = await boxOf(items[0]!);
		expect(tabs.y - first.y).toBeLessThanOrEqual(120);
	},
);

Then('it doesn\'t say "Generated"', async ({ page }) => {
	await expect(page.getByText(GENERATED, { exact: true })).toHaveCount(0);
});

// REQ-900-2

When(
	'I open its comic page on a 1280 px wide screen and move focus to "Library"',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await gotoHydrated(page, ctx.comicUrl!);
		await tabTo(page, libraryLink(page));
	},
);

Then('a tooltip says "Library"', async ({ page }) => {
	// The Kit's popup has no role, and the icon button is named by its aria-label, so the only
	// text "Library" on the page is the tooltip's.
	await expect(page.getByText(m.library(), { exact: true })).toBeVisible();
});

// REQ-900-3

Then(
	'the title in the left panel is one line, cut short with "…", and a screen reader still hears all of it',
	async ({ page, ctx }) => {
		const { title } = await storedComic(page, ctx.comicUrl!);
		const heading = page.getByRole('heading', { level: 1 });
		const left = await boxOf(leftPanel(page));
		await expect(heading).toBeVisible();
		// All of it is in the page, only drawn short.
		await expect(heading).toHaveText(title);
		const shape = await heading.evaluate((el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
			const cut = [el, ...el.querySelectorAll('*')].some((node) => {
				const style = getComputedStyle(node);
				return style.textOverflow === 'ellipsis' && node.scrollWidth > node.clientWidth;
			});
			return { lines: lines.size, cut };
		});
		const box = await boxOf(heading);
		expect(box.x + box.width).toBeLessThanOrEqual(left.x + left.width + 1);
		expect(shape.lines).toBe(1);
		expect(shape.cut).toBe(true);
	},
);

// REQ-900-4

When(
	'I open its comic page on a 1280 px wide screen, move focus to "Pages" and press the Right arrow',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await gotoHydrated(page, ctx.comicUrl!);
		await tabTo(page, tabsOf(page).getByRole('tab', { name: m.pagesTab(), exact: true }));
		await page.keyboard.press('ArrowRight');
	},
);

Then('"Cast" is chosen and lists the characters', async ({ page, ctx }) => {
	const cast = tabsOf(page).getByRole('tab', { name: m.inspectorCast(), exact: true });
	await expect(cast).toHaveAttribute('aria-selected', 'true');
	const tab = page.getByRole('tabpanel', { name: m.inspectorCast(), exact: true });
	const { characters } = await storedComic(page, ctx.comicUrl!);
	expect(characters.length).toBeGreaterThan(0);
	for (const { name } of characters) {
		await expect(castRow(tab, name)).toBeVisible();
	}
});

// REQ-900-5

Then('the Pages tab lists the cover and the pages, and no characters', async ({ page, ctx }) => {
	const pages = page.getByRole('tabpanel', { name: m.pagesTab(), exact: true });
	const workspace = new WorkspacePage(page);
	await expect(workspace.cover).toBeVisible();
	const { panels, characters } = await storedComic(page, ctx.comicUrl!);
	await expect(workspace.panels).toHaveCount(panels.length);
	await expect(pages.getByRole('heading', { name: m.inspectorCast(), exact: true })).toHaveCount(0);
	await expect(workspace.characters).toHaveCount(0);
	for (const { name } of characters) {
		await expect(pages.getByText(name, { exact: true })).toHaveCount(0);
	}
});

// REQ-900-6

When(
	'I open its comic page on a 1280 px wide screen and scroll the Pages tab to the top',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 1280, height: 900 });
		await gotoHydrated(page, ctx.comicUrl!);
		// Whatever scrolls in the left panel: the list, not the foot.
		await leftPanel(page).evaluate((el) => {
			for (const node of [el, ...el.querySelectorAll('*')]) {
				node.scrollTop = 0;
			}
		});
	},
);

/** The foot: Settings at the bottom edge of the left panel, in view. */
async function expectSettingsAtFoot(page: Page) {
	const settings = settingsLink(page);
	await expect(settings).toBeInViewport();
	const left = await boxOf(leftPanel(page));
	const box = await boxOf(settings);
	expect(left.y + left.height - (box.y + box.height)).toBeLessThanOrEqual(24);
	expect(box.y).toBeGreaterThan(left.y + left.height / 2);
}

Then(
	'"Add page" and "Settings" are in view at the bottom of the left panel, below the list',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		const add = page.getByRole('button', { name: m.addPage(), exact: true });
		await expect(add).toBeInViewport();
		// The list runs on below the window, so the foot is not just its last row.
		await expect(workspace.panels.last()).not.toBeInViewport();
		await expectSettingsAtFoot(page);
		const [addBox, firstBox, settingsBox] = [
			await boxOf(add),
			await boxOf(workspace.panels.first()),
			await boxOf(settingsLink(page)),
		];
		expect(addBox.y).toBeGreaterThan(firstBox.y);
		expect(settingsBox.y).toBeGreaterThanOrEqual(addBox.y);
	},
);

When('I choose the Cast tab', async ({ page }) => {
	await castTab(page);
});

Then('"Settings" is still at the bottom, and there is no "Add page"', async ({ page }) => {
	await expectSettingsAtFoot(page);
	await expect(page.getByRole('button', { name: m.addPage(), exact: true })).toHaveCount(0);
});
