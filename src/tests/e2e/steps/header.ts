import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../bdd';
import { UPRIGHT } from '../safeArea';
import { gotoHydrated } from '../gotoHydrated';
import { HeaderPage } from '../utils/headerPage';

const WIDE = { width: 1024, height: 768 };
const PHONE = { width: 320, height: 640 };

/** The header links a scenario names, by their English label. */
const LINKS = { Comics: () => m.comics(), Settings: () => m.settings() } as const;

function linkName(label: string) {
	const name = LINKS[label as keyof typeof LINKS];
	if (!name) {
		throw new Error(`No header link "${label}"`);
	}
	return name();
}

function navLink(page: Page, label: string) {
	return new HeaderPage(page).mainNav().getByRole('link', { name: linkName(label), exact: true });
}

async function expectIconButton(link: Locator, label: string) {
	await expect(link).toHaveAttribute('data-slot', 'button');
	await expect(link.locator('svg[aria-hidden="true"]')).toHaveCount(1);
	await expect(link).toHaveAccessibleName(linkName(label));
}

When('I open my library on a wide screen', async ({ page }) => {
	await page.setViewportSize(WIDE);
	await gotoHydrated(page, '/');
});

When('I open my library on a phone and open the menu', async ({ page }) => {
	await page.setViewportSize(PHONE);
	await gotoHydrated(page, '/');
	await new HeaderPage(page).openMenu();
});

When("I open the comic's page on a wide screen", async ({ page, ctx }) => {
	await page.setViewportSize(WIDE);
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
});

When('I open Settings without an API key saved', async ({ page }) => {
	await gotoHydrated(page, '/settings');
});

// The wide header and the phone menu share one navigation landmark name; only one is shown.
for (const where of ['header', 'menu']) {
	Then(
		`the ${where} shows {string} and {string} as buttons, each with an icon a screen reader skips`,
		async ({ page }, first: string, second: string) => {
			for (const label of [first, second]) {
				await expectIconButton(navLink(page, label), label);
			}
		},
	);
}

Then(
	'{string} is marked as the current page and looks different from {string}',
	async ({ page }, current: string, other: string) => {
		const currentLink = navLink(page, current);
		const otherLink = navLink(page, other);
		await expect(currentLink).toHaveAttribute('aria-current', 'page');
		await expect(otherLink).not.toHaveAttribute('aria-current');
		const background = (link: Locator) =>
			link.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(await background(currentLink)).not.toBe(await background(otherLink));
	},
);

Then(
	'every button, button-styled link and button-like trigger on it shows a pointer cursor',
	async ({ page }) => {
		const controls = await page.evaluate(() =>
			[
				...document.querySelectorAll<HTMLElement>(
					'button:not(:disabled), [role="button"], [data-slot="button"]',
				),
			]
				// Disabled controls keep the default cursor (REQ-468-4), as app.css leaves them.
				.filter((el) => el.checkVisibility() && !el.matches(':disabled, [aria-disabled="true"]'))
				.map((el) => ({
					control: el.outerHTML.slice(0, 80),
					cursor: getComputedStyle(el).cursor,
				})),
		);
		// A comic page has buttons, button links and menu triggers, or the check proves nothing.
		expect(controls.length).toBeGreaterThan(5);
		expect(controls.filter(({ cursor }) => cursor !== 'pointer')).toEqual([]);
	},
);

Then('the disabled {string} button shows the default cursor', async ({ page }, label: string) => {
	expect(label).toBe(m.saveConfig());
	const button = page.getByRole('button', { name: m.saveConfig() });
	await expect(button).toBeDisabled();
	await expect(button).not.toHaveCSS('cursor', 'pointer');
});

/** The header's box, and how far the page is scrolled. */
function headerBox(page: Page) {
	return page.evaluate(() => {
		const box = document.querySelector('header')?.getBoundingClientRect();
		return { top: box?.top ?? NaN, bottom: box?.bottom ?? NaN, scrolled: window.scrollY };
	});
}

async function scrollToBottom(page: Page) {
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}

When(
	"I open the comic's page on a phone and on a wide screen and scroll to the bottom",
	async ({ page, ctx }) => {
		ctx.headers = [];
		for (const viewport of [PHONE, WIDE]) {
			await page.setViewportSize(viewport);
			await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
			await scrollToBottom(page);
			ctx.headers.push({ width: viewport.width, ...(await headerBox(page)) });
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

When('I open my library and scroll down', async ({ page }) => {
	// An empty library is short; a low screen makes it scroll, the way a full one does.
	await page.setViewportSize({ width: UPRIGHT.viewport.width, height: 300 });
	await gotoHydrated(page, '/');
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
			card: getComputedStyle(document.documentElement).getPropertyValue('--card').trim(),
		};
	});
	expect(header.top).toBeCloseTo(0, 0);
	expect(header.height).toBeGreaterThan(UPRIGHT.insets.top);
	expect(header.background).not.toBe('rgba(0, 0, 0, 0)');
	expect(header.card).not.toBe('');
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

When('I open its first panel on a phone and scroll down', async ({ page, ctx }) => {
	const [panel] = comicFrom(ctx).panels;
	await page.setViewportSize(PHONE);
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}/${panel?.id}`);
	await scrollToBottom(page);
});

Then(
	'{string} and {string} stay just below the header, not hidden behind it',
	async ({ page }, prev, next) => {
		expect([prev, next]).toEqual([m.previousPanel(), m.nextPanel()]);
		const { bottom } = await headerBox(page);
		// The sticky bar holds Prev and Next; it sits right under the header, whatever the header's height.
		const bar = await page.evaluate(() => {
			const link = document.querySelector('main a[href*="/comic/"][aria-label]');
			let node = link?.parentElement ?? null;
			while (node && getComputedStyle(node).position !== 'sticky') {
				node = node.parentElement;
			}
			return node ? node.getBoundingClientRect().top : NaN;
		});
		expect(bar, 'the bar sticks right below the header').toBeCloseTo(bottom, 0);
		// The comic's first panel has no earlier one, so Prev is a disabled stand-in, not a link.
		const stepNext = page.getByRole('link', { name: next, exact: true });
		await expect(stepNext).toBeVisible();
		expect((await stepNext.boundingBox())?.y ?? 0).toBeGreaterThanOrEqual(bottom - 0.5);
		await expect(page.getByText(prev, { exact: true }).first()).toBeVisible();
		const hit = await stepNext.evaluate((el) => {
			const box = el.getBoundingClientRect();
			return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
		});
		expect(hit, 'nothing covers Next').toBe(true);
	},
);

When(
	"I open the comic's page on a phone, scroll to the bottom and tab back up through it",
	async ({ page, ctx }) => {
		await page.setViewportSize(PHONE);
		await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
		await scrollToBottom(page);
		ctx.reached = [];
		for (let presses = 0; presses < 60; presses++) {
			await page.keyboard.press('Shift+Tab');
			const reached = await page.evaluate(() => {
				const el = document.activeElement;
				if (!el || el === document.body || el.closest('header')) {
					return null;
				}
				const box = el.getBoundingClientRect();
				const banner = document.querySelector('header')?.getBoundingClientRect();
				const bannerBottom = banner?.bottom ?? 0;
				return {
					label: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`,
					headerTop: banner?.top ?? NaN,
					gap: box.top - bannerBottom,
					below: window.innerHeight - box.bottom,
				};
			});
			if (reached) {
				ctx.reached.push(reached);
			} else if (await page.evaluate(() => !!document.activeElement?.closest('header'))) {
				break;
			}
		}
	},
);

Then('every control I reach is fully visible below the header', async ({ ctx }) => {
	expect(ctx.reached?.length, 'controls reached with Shift+Tab').toBeGreaterThan(3);
	// "Below the header" means the header is there: a header scrolled away hides nothing.
	expect((ctx.reached ?? []).filter(({ headerTop }) => Math.abs(headerTop) > 0.5)).toEqual([]);
	const hidden = (ctx.reached ?? []).filter(({ gap, below }) => gap < -0.5 || below < -0.5);
	expect(hidden).toEqual([]);
});
