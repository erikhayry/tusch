import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { UPRIGHT } from '../../safeArea';
import { viewPath } from '../../everyView';
import { VIEW_NAMES, VIEWERS, VIEWS, type ViewName } from '../../views';
import { HeaderPage } from '../pages/headerPage';

When('I open each view but the viewer', async ({ page, ctx }) => {
	ctx.views = [];
	// The Reader has its own bar instead (docs/rules/architecture.md, "Routes").
	for (const name of VIEW_NAMES.filter((view) => !VIEWERS.includes(view))) {
		await gotoHydrated(page, await viewPath(page, name));
		ctx.views.push(name);
	}
});

Then(
	'each has one header, outside its main content, whose {string} link takes me to my library',
	async ({ page, ctx }, wordmark: string) => {
		expect(wordmark).toBe(m.tusch());
		expect(ctx.views?.length).toBeGreaterThan(0);
		const header = new HeaderPage(page);
		for (const name of ctx.views ?? []) {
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
	"the header's navigation links {string} and {string}, marking {string} as the current page",
	async ({ page }, first: string, second: string, current: string) => {
		const header = new HeaderPage(page);
		for (const [label, href] of [
			[first, VIEWS.library],
			[second, VIEWS.settings],
		] as const) {
			const link = header.navLink(label);
			await expect(link).toHaveAttribute('href', href);
			if (label === current) {
				await expect(link).toHaveAttribute('aria-current', 'page');
			} else {
				await expect(link).not.toHaveAttribute('aria-current');
			}
		}
	},
);

Then(
	'the header shows {string} and {string} as links, each with an icon a screen reader skips',
	async ({ page }, first: string, second: string) => {
		const header = new HeaderPage(page);
		for (const label of [first, second]) {
			const link = header.navLink(label);
			await expect(link).toBeVisible();
			await expect(link.locator('svg[aria-hidden="true"]')).toHaveCount(1);
		}
	},
);

Then(
	'{string} is marked as the current page and looks different from {string}',
	async ({ page }, current: string, other: string) => {
		const header = new HeaderPage(page);
		const currentLink = header.navLink(current);
		const otherLink = header.navLink(other);
		await expect(currentLink).toHaveAttribute('aria-current', 'page');
		await expect(otherLink).not.toHaveAttribute('aria-current');
		const background = (link: Locator) =>
			link.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(await background(currentLink)).not.toBe(await background(otherLink));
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

Then("the header's colour fills the screen above it, behind the notch", async ({ page }) => {
	const header = await page.evaluate(() => {
		const el = document.querySelector('header');
		const box = el?.getBoundingClientRect();
		return {
			top: box?.top ?? NaN,
			height: box?.height ?? 0,
			background: el ? getComputedStyle(el).backgroundColor : '',
		};
	});
	expect(header.top).toBeCloseTo(0, 0);
	expect(header.height).toBeGreaterThan(UPRIGHT.insets.top);
	expect(header.background).not.toBe('rgba(0, 0, 0, 0)');
});

Then('no page text shows above the header', async ({ page }) => {
	// Every point of the notch area, scanned across the width, belongs to the header.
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
	// A key field is a password input, which has no textbox role: every field, by its tag.
	const fields = page.getByRole('main').locator('input:not([type="hidden"]), textarea');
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
