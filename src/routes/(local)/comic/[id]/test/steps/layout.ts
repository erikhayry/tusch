import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { panelStrip } from '../utils/overview';

/** The cards a scenario names, by their heading. */
const CARDS = {
	Cover: () => m.cover(),
	'Comic settings': () => m.comicSettings(),
	Panels: () => m.panels(),
	Pages: () => m.pages(),
	Characters: () => m.characters(),
} as const;

function card(page: Page, label: string): Locator {
	const name = CARDS[label as keyof typeof CARDS];
	if (!name) {
		throw new Error(`No card called "${label}"`);
	}
	return page.getByRole('heading', { name: name(), level: 2, exact: true });
}

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	expect(box, `${locator} is laid out`).not.toBeNull();
	return box ?? { x: 0, y: 0, width: 0, height: 0 };
}

When(/^I open the comic page on a (\d+) px wide screen$/, async ({ page, ctx }, width: string) => {
	await page.setViewportSize({ width: Number(width), height: 800 });
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
});

Then(
	'{string} and {string} are in the left column, {string} and {string} in the right one',
	async ({ page }, a: string, b: string, c: string, d: string) => {
		const labels = [a, b, c, d];
		const [leftTop, leftBottom, rightTop, rightBottom] = await Promise.all(
			labels.map((label) => boxOf(card(page, label))),
		);
		expect(leftBottom.x).toBe(leftTop.x);
		expect(rightBottom.x).toBe(rightTop.x);
		expect(leftTop.x + leftTop.width).toBeLessThanOrEqual(rightTop.x);
		expect(leftBottom.y).toBeGreaterThan(leftTop.y);
		expect(rightBottom.y).toBeGreaterThan(rightTop.y);
	},
);

Then('Tab reaches the Cover card before the Panels card', async ({ page }) => {
	// Tab from the top until the first panel link, noting the card (nearest <h2>) of each stop.
	const firstPanel = panelStrip(page).getByRole('link').first();
	const visited: (string | undefined)[] = [];
	for (let presses = 0; presses < 60; presses++) {
		if (await firstPanel.evaluate((el) => el === document.activeElement)) {
			break;
		}
		await page.keyboard.press('Tab');
		visited.push(
			await page.evaluate(() => {
				const focused = document.activeElement;
				const before = [...document.querySelectorAll('h2')].filter(
					(heading) =>
						focused && heading.compareDocumentPosition(focused) & Node.DOCUMENT_POSITION_FOLLOWING,
				);
				return before.at(-1)?.textContent?.trim();
			}),
		);
	}
	await expect(firstPanel).toBeFocused();
	expect(visited).toContain(m.cover());
	expect(visited.indexOf(m.cover())).toBeLessThan(visited.indexOf(m.panels()));
});

Then(
	'the cards read {string}, {string}, {string}, {string} and {string} from top to bottom',
	async ({ page }, a: string, b: string, c: string, d: string, e: string) => {
		const labels = [a, b, c, d, e];
		const tops: number[] = [];
		for (const label of labels) {
			tops.push((await boxOf(card(page, label))).y);
		}
		expect([...tops].sort((a, b) => a - b)).toEqual(tops);
		await expect(page.getByRole('heading', { level: 2 })).toHaveText(
			labels.map((label) => CARDS[label as keyof typeof CARDS]()),
		);
	},
);
