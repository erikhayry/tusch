import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { generatingDialog } from './generatingOverlay';
import { gotoHydrated } from './gotoHydrated';
import { typeInto } from './keyboard';
import { NARROW_VIEWS, test, VIEW_ACTIONS, VIEW_NAMES, type ViewName } from './views';

type OpenView = (name: ViewName) => Promise<Page>;

/**
 * Visual baselines for every view (docs/rules/testing.md, "Screenshots").
 * Baselines are Linux-only and are generated and compared in CI inside the
 * Playwright container. Locally they are skipped unless PLAYWRIGHT_SCREENSHOTS=1.
 */
test.skip(
	process.env.PLAYWRIGHT_SCREENSHOTS !== '1',
	'Screenshots run in CI (Linux container); see pnpm screenshots:update',
);

async function settle(page: Page) {
	// Lazy images only start loading once scrolled near the viewport, and a
	// full-page screenshot doesn't scroll, so reveal each one first.
	await page.evaluate(async () => {
		for (const image of document.images) {
			image.scrollIntoView();
			// Wait a frame per image: a lazy image scrolled past within one frame never starts loading,
			// and its load event then never fires.
			await new Promise((frame) => requestAnimationFrame(() => frame(null)));
		}
		window.scrollTo(0, 0);
	});
	await page.waitForLoadState('networkidle');
	// Wait for every <img> to finish loading (or fail to the placeholder).
	await page.evaluate(() =>
		Promise.all(
			Array.from(document.images).map((image) =>
				image.complete && (image.naturalWidth > 0 || !image.currentSrc)
					? null
					: new Promise((done) => (image.onload = image.onerror = done)),
			),
		),
	);
	// decoding="async" images can still be unpainted once loaded; a full-page
	// shot taken before the decode finishes shows them blank.
	await page.evaluate(() =>
		Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => null))),
	);
}

/**
 * What changes between runs: the generating dialog's elapsed timer ticks every second,
 * and the raw view's JSON holds the made comic's random ids.
 */
function volatile(page: Page, name: ViewName): Locator[] {
	const timer = generatingDialog(page).getByRole('timer');
	return name === 'raw' ? [timer, page.getByRole('region', { name: m.rawComicJson() })] : [timer];
}

async function snapshot(
	openView: OpenView,
	name: ViewName,
	file: string = name,
	action: ((page: Page) => Promise<void>) | undefined = VIEW_ACTIONS[name],
	fullPage = true,
) {
	const page = await openView(name);
	await settle(page);
	// After settling: a view's action can hold a request open, which keeps the network busy.
	await action?.(page);
	await expect(page).toHaveScreenshot(`${file}.png`, {
		fullPage,
		mask: volatile(page, name),
	});
}

test.describe('screenshots', { tag: '@REQ-479-9' }, () => {
	for (const name of VIEW_NAMES) {
		if (NARROW_VIEWS.includes(name)) {
			continue;
		}
		test(name, async ({ openView }) => {
			await snapshot(openView, name);
		});
	}

	test.describe('dark colour scheme', () => {
		test.use({ colorScheme: 'dark' });
		// Only these three views get dark baselines; axe scans all of them in dark.
		for (const name of ['landing', 'comic', 'settings'] as const) {
			test(name, async ({ openView }) => {
				const page = await openView(name);
				await settle(page);
				await expect(page).toHaveScreenshot(`${name}-dark.png`, { fullPage: true });
			});
		}
	});

	// The library's narrow layout: one card per row (REQ-235-3, REQ-040).
	test.describe('narrow', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('landing-narrow', async ({ openView }) => {
			await snapshot(openView, 'landing', 'landing-narrow');
		});

		// The Theme menu at 390 px: the button sits beside the icon links (REQ-419).
		test('theme-menu-narrow', async ({ openView }) => {
			await snapshot(openView, 'theme-menu', 'theme-menu-narrow');
		});

		// The create form's narrow layout keeps "Create comic" in reach (REQ-296-2). The screen
		// scrolled to the end of the form, as a phone shows it: a full-page shot draws the sticky
		// header or the sticky bar where the scroll leaves it, mid-page (REQ-485-1).
		test('create-narrow', async ({ openView }) => {
			await snapshot(
				openView,
				'create',
				'create-narrow',
				(page) => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)),
				false,
			);
		});

		// The comic overview stacks its cards in one column below 48em (REQ-040, REQ-297).
		test('comic-narrow', async ({ openView }) => {
			await snapshot(openView, 'comic', 'comic-narrow');
		});

		// The settings cards stack in one column at 390 px (#300).
		test('settings-narrow', async ({ openView }) => {
			await snapshot(openView, 'settings', 'settings-narrow');
		});

		// The viewer's header is icon links below 48em (REQ-299-1, REQ-040).
		test('view-narrow', async ({ openView }) => {
			await snapshot(openView, 'view', 'view-narrow');
		});

		// The panel editor below 48em: the sticky bar and list, and Prev/Next at the bottom (REQ-323-1, REQ-238-2).
		test('mobile-panel', async ({ openView }) => {
			await snapshot(openView, 'mobile-panel');
		});

		// The overlay's card is narrower below 48em (REQ-301-1, REQ-040).
		test('mobile-panel-generating', async ({ openView }) => {
			await snapshot(openView, 'mobile-panel-generating');
		});
	});

	test('settings after adding a key', async ({ page }) => {
		await gotoHydrated(page, '/settings');
		await typeInto(page, page.getByRole('textbox', { name: m.byok() }), 'mock key');
		await page.keyboard.press('Enter');
		await expect(page.getByText(m.keyAdded())).toBeVisible();
		await settle(page);
		await expect(page).toHaveScreenshot('settings-key-added.png', { fullPage: true });
	});
});
