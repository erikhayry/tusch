import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../bdd';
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
				.filter((el) => el.checkVisibility())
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
