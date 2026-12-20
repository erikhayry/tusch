import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { UPRIGHT } from '../../safeArea';
import { viewPath } from '../../everyView';
import { LIBRARIES, OVER_LIBRARY, VIEW_NAMES, VIEWERS, VIEWS, type ViewName } from '../../views';
import { HeaderPage } from '../pages/headerPage';
import { LibraryPage } from '../../library/pages/libraryPage';

When('I open each view but the viewer', async ({ page, ctx }) => {
	ctx.views = [];
	// The Reader has its own bar instead (docs/rules/architecture.md, "Routes").
	for (const name of VIEW_NAMES.filter((view) => !VIEWERS.includes(view))) {
		await gotoHydrated(page, await viewPath(page, name));
		ctx.views.push(name);
	}
});

Then(
	'my library has a side panel with the {string} wordmark, {string} and {string}, and no header',
	async ({ page }, wordmark: string, importLabel: string, settings: string) => {
		expect([wordmark, importLabel, settings]).toEqual([m.tusch(), m.importComic(), m.settings()]);
		await gotoHydrated(page, VIEWS.library);
		const side = new LibraryPage(page).side;
		await expect(side.getByText(wordmark, { exact: true })).toBeVisible();
		await expect(side.getByRole('button', { name: importLabel, exact: true })).toBeVisible();
		await expect(side.getByRole('link', { name: settings, exact: true })).toHaveAttribute(
			'href',
			VIEWS.settings,
		);
		// The banner is the side panel, not the shared header: it has no link to the Library.
		await expect(page.getByRole('banner')).toHaveCount(1);
		await expect(side.getByRole('link', { name: m.library(), exact: true })).toHaveCount(0);
		await expect(page.getByRole('main').getByRole('banner')).toHaveCount(0);
	},
);

Then(
	'every other view has one header, outside its main content, whose {string} link takes me to my library',
	async ({ page, ctx }, wordmark: string) => {
		expect(wordmark).toBe(m.tusch());
		const others = (ctx.views ?? []).filter(
			(name) => ![...LIBRARIES, ...OVER_LIBRARY].includes(name as ViewName),
		);
		expect(others.length).toBeGreaterThan(0);
		const header = new HeaderPage(page);
		for (const name of others) {
			await gotoHydrated(page, await viewPath(page, name as ViewName));
			await expect(header.banner, name).toHaveCount(1);
			await expect(page.getByRole('main').getByRole('banner'), name).toHaveCount(0);
			const link = header.bannerLink(wordmark);
			await expect(link, name).toHaveAttribute('href', '/');
			await activate(page, link);
			await expect(page, name).toHaveURL((url) => url.pathname === '/');
		}
	},
);

Then(
	"the header's navigation links {string} and {string}, marking neither as the current page",
	async ({ page }, first: string, second: string) => {
		const header = new HeaderPage(page);
		for (const [label, href] of [
			[first, VIEWS.library],
			[second, VIEWS.settings],
		] as const) {
			const link = header.navLink(label);
			await expect(link).toHaveAttribute('href', href);
			await expect(link).not.toHaveAttribute('aria-current');
		}
	},
);

Then(
	'the side panel shows {string} and {string}, each with an icon a screen reader skips',
	async ({ page }, first: string, second: string) => {
		expect([first, second]).toEqual([m.importComic(), m.settings()]);
		const side = new LibraryPage(page).side;
		for (const item of [
			side.getByRole('button', { name: first, exact: true }),
			side.getByRole('link', { name: second, exact: true }),
		]) {
			await expect(item).toBeVisible();
			await expect(item.locator('svg[aria-hidden="true"]')).toHaveCount(1);
		}
	},
);

async function scrollToBottom(page: Page) {
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

When('I open my library and scroll down', async ({ page }) => {
	// An empty library is short; a low screen makes it scroll, the way a full one does.
	await page.setViewportSize({ width: UPRIGHT.viewport.width, height: 240 });
	await gotoHydrated(page, VIEWS.library);
	await scrollToBottom(page);
});

// The Library's side panel is a bar at the top on a phone (#787).
Then(
	'the bar with {string} stays at the top, its colour fills the screen behind the notch',
	async ({ page }, wordmark: string) => {
		const side = new LibraryPage(page).side;
		await expect(side.getByText(wordmark, { exact: true })).toBeInViewport();
		const header = await side.evaluate((el) => {
			const box = el.getBoundingClientRect();
			return { top: box.top, height: box.height, background: getComputedStyle(el).backgroundColor };
		});
		expect(header.top).toBeCloseTo(0, 0);
		expect(header.height).toBeGreaterThan(UPRIGHT.insets.top);
		expect(header.background).not.toBe('rgba(0, 0, 0, 0)');
	},
);

Then('no page text shows above it', async ({ page }) => {
	// Every point of the notch area, scanned across the width, belongs to the bar.
	const strangers = await page.evaluate((notch) => {
		const found: string[] = [];
		for (let y = 1; y < notch; y += 6) {
			for (let x = 1; x < window.innerWidth; x += 40) {
				const hit = document.elementFromPoint(x, y);
				if (!hit?.closest('header')) {
					found.push(`${hit?.tagName ?? 'nothing'} at ${x},${y}`);
				}
			}
		}
		return found;
	}, UPRIGHT.insets.top);
	expect(strangers).toEqual([]);
});

// REQ-294-6: a phone zooms into a text field smaller than 16 px.

Then('every text field on it is at least 16 px', async ({ page }) => {
	// A key field is a password input, which has no textbox role: every field, by its tag. A
	// view drawn as a dialog over another has its fields in the dialog (#793).
	const dialog = page.getByRole('dialog');
	const root = (await dialog.count()) > 0 ? dialog : page.getByRole('main');
	const fields = root.locator('input:not([type="hidden"]), textarea');
	const sizes = await fields.evaluateAll((elements) =>
		elements.map((element) => parseFloat(getComputedStyle(element).fontSize)),
	);
	expect(sizes.length).toBeGreaterThan(0);
	for (const size of sizes) {
		expect(size).toBeGreaterThanOrEqual(16);
	}
});

// REQ-468-3 and REQ-539-1, on a comic's page, the longest page with the most controls.

When("I open the comic's page on a wide screen", async ({ page, ctx }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, ctx.comicUrl!);
});

Then(
	'every button, button-styled link and button-like trigger on it shows a pointer cursor',
	async ({ page }) => {
		const controls = await page.evaluate(() =>
			[
				...document.querySelectorAll<HTMLElement>(
					'button:not(:disabled), [role="button"], [role="tab"], a[href]',
				),
			]
				// Disabled controls keep the default cursor (REQ-468-4).
				.filter((el) => el.checkVisibility() && !el.matches('[aria-disabled="true"]'))
				.map((el) => ({ control: el.outerHTML.slice(0, 80), cursor: getComputedStyle(el).cursor })),
		);
		// A comic page has buttons, tabs and links styled as buttons, or the check proves nothing.
		expect(controls.length).toBeGreaterThan(5);
		expect(controls.filter(({ cursor }) => cursor !== 'pointer')).toEqual([]);
	},
);

When(
	"I open the comic's page on a phone and on a wide screen and scroll to the bottom",
	async ({ page, ctx }) => {
		ctx.headers = [];
		// Low screens, so the page scrolls whatever the comic holds.
		for (const width of [UPRIGHT.viewport.width, 1280]) {
			await page.setViewportSize({ width, height: 400 });
			await gotoHydrated(page, ctx.comicUrl!);
			await scrollToBottom(page);
			const box = await page.evaluate(() => ({
				top: document.querySelector('header')?.getBoundingClientRect().top ?? NaN,
				scrolled: window.scrollY,
			}));
			ctx.headers.push({ width, ...box });
		}
	},
);

Then('the header with {string} is still at the top of the screen', async ({ page, ctx }, name) => {
	expect(name).toBe(m.tusch());
	await expect(new HeaderPage(page).bannerLink(name)).toBeInViewport();
	expect(ctx.headers).toHaveLength(2);
	for (const { width, top, scrolled } of ctx.headers ?? []) {
		expect(scrolled, `${width}px wide was scrolled`).toBeGreaterThan(0);
		expect(top, `${width}px wide: header top`).toBeCloseTo(0, 0);
	}
});
