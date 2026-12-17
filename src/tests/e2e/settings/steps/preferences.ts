import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { HeaderPage } from '../../app/pages/headerPage';
import { head, headerColour, near, toRgb } from '../../app/pages/installedApp';
import { tabTo } from '../../keyboard';
import { VIEWS } from '../../views';
import { SettingsPage } from '../pages/settingsPage';

type Group = NonNullable<Ctx['group']>;

/** The page's paper, as sRGB: what "light" and "dark" mean to someone looking at it. */
async function paper(page: Page) {
	const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
	return toRgb(page, background);
}

const brightness = ([r, g, b]: readonly number[]) => ((r ?? 0) + (g ?? 0) + (b ?? 0)) / 3;

async function expectScheme(page: Page, scheme: 'light' | 'dark') {
	await expect
		.poll(async () => brightness(await paper(page)), { message: `the page is ${scheme}` })
		[scheme === 'dark' ? 'toBeLessThan' : 'toBeGreaterThan'](128);
}

/**
 * Picks a choice and marks the window first, so a Then step can tell the choice applied
 * without a reload.
 */
async function choose(page: Page, ctx: Ctx, group: Group, choice: string) {
	await page.evaluate(() => {
		(window as { tuschSameWindow?: boolean }).tuschSameWindow = true;
	});
	await new SettingsPage(page).choose(group, choice);
	ctx.group = group;
}

const sameWindow = (page: Page) =>
	page.evaluate(() => (window as { tuschSameWindow?: boolean }).tuschSameWindow === true);

Given(/^my system asks for a (light|dark) colour scheme$/, async ({ page }, scheme: string) => {
	await page.emulateMedia({ colorScheme: scheme === 'dark' ? 'dark' : 'light' });
});

Given('I open Settings', async ({ page }) => {
	await new SettingsPage(page).goto();
});

When(
	/^I choose "([^"]*)" in the "(Language|Appearance)" group( in Settings)?$/,
	async ({ page, ctx }, choice: string, group: Group, inSettings: string | undefined) => {
		if (inSettings) {
			await new SettingsPage(page).goto();
		}
		await choose(page, ctx, group, choice);
	},
);

Given(
	/^I chose "([^"]*)" in the "(Language|Appearance)" group in Settings$/,
	async ({ page, ctx }, choice: string, group: Group) => {
		await new SettingsPage(page).goto();
		await choose(page, ctx, group, choice);
	},
);

When(/^I choose "([^"]*)" there$/, async ({ page, ctx }, choice: string) => {
	const group = ctx.group;
	if (!group) {
		throw new Error('No group was named before "there"');
	}
	await choose(page, ctx, group, choice);
});

Then(
	/^(?:the|its) "(Language|Appearance)" group shows "([^"]*)" chosen$/,
	async ({ page, ctx }, group: Group, choice: string) => {
		ctx.group = group;
		await expect(new SettingsPage(page).choice(group, choice)).toHaveAttribute(
			'aria-checked',
			'true',
		);
	},
);

// REQ-419

Then(
	/^the page (?:turns|is) (light|dark)(?: right away| again)?$/,
	async ({ page }, scheme: string) => {
		await expectScheme(page, scheme === 'dark' ? 'dark' : 'light');
		expect(await sameWindow(page), 'it applied without a reload').toBe(true);
	},
);

Then('focus stays on {string}', async ({ page }, choice: string) => {
	await expect(new SettingsPage(page).choice('Appearance', choice)).toBeFocused();
});

When('I come back to the settings page later', async ({ page }) => {
	// Read as the document finishes parsing, before the app's own scripts run: the theme
	// must already be set then, by the script in <head> (src/styles/theme-script.ts).
	await page.addInitScript(() => {
		document.addEventListener('readystatechange', () => {
			if (document.readyState === 'interactive') {
				(window as { tuschParsedTheme?: string }).tuschParsedTheme =
					document.documentElement.dataset.theme ?? 'none';
			}
		});
	});
	await gotoHydrated(page, VIEWS.settings);
	await new SettingsPage(page).loaded();
});

Then('it is dark from the first paint, never light first', async ({ page }) => {
	const parsed = await page.evaluate(
		() => (window as { tuschParsedTheme?: string }).tuschParsedTheme,
	);
	expect(parsed, 'the theme before any app script ran').toBe('dark');
	await expectScheme(page, 'dark');
});

When('I Tab to the {string} group', async ({ page, ctx }, group: Group) => {
	ctx.group = group;
	const settings = new SettingsPage(page);
	await tabTo(page, settings.choiceGroup(group).locator('[role="radio"][aria-checked="true"]'));
});

Then(
	'I hear a group of three choices {string}, {string} and {string}, with the current one chosen',
	async ({ page, ctx }, first: string, second: string, third: string) => {
		const settings = new SettingsPage(page);
		const group = ctx.group ?? 'Appearance';
		const radios = settings.choiceGroup(group).getByRole('radio');
		await expect(radios).toHaveCount(3);
		for (const [index, choice] of [first, second, third].entries()) {
			await expect(radios.nth(index)).toHaveAccessibleName(settings.choiceName(choice));
		}
		// Nothing chosen yet, so the page follows the system: "System" is the current one.
		await expect(settings.choice(group, first)).toHaveAttribute('aria-checked', 'true');
		await expect(settings.choice(group, first)).toBeFocused();
		await page.evaluate(() => {
			(window as { tuschSameWindow?: boolean }).tuschSameWindow = true;
		});
	},
);

When('I press the down arrow', async ({ page }) => {
	await page.keyboard.press('ArrowDown');
});

Then('the next choice is chosen and applied at once', async ({ page }) => {
	const light = new SettingsPage(page).choice('Appearance', 'Light');
	await expect(light).toHaveAttribute('aria-checked', 'true');
	await expect(light).toBeFocused();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	expect(await sameWindow(page)).toBe(true);
});

// REQ-479-5

Then("the browser's bar turns the header's navy right away", async ({ page }) => {
	await expect
		.poll(async () => {
			const { themeColor } = await head(page);
			return near(await toRgb(page, themeColor ?? ''), await headerColour(page), 6);
		})
		.toBe(true);
	const [red, , blue] = await headerColour(page);
	expect(blue, 'navy').toBeGreaterThan(red);
	expect(await sameWindow(page)).toBe(true);
});

// REQ-294-3

Then('Settings is in Swedish at once, and {string} is chosen', async ({ page }, choice: string) => {
	const settings = new SettingsPage(page, 'sv-se');
	await expect(page.locator('html')).toHaveAttribute('lang', 'sv-se');
	await expect(page.getByRole('heading', { level: 1, name: settings.t(m.settings) })).toBeVisible();
	await expect(settings.keyGroup).toBeVisible();
	// The header is redrawn in Swedish too, and the title follows.
	await expect(
		new HeaderPage(page).banner.getByRole('link', { name: settings.t(m.library), exact: true }),
	).toBeVisible();
	await expect(page).toHaveTitle(`${settings.t(m.settings)} · ${settings.t(m.tusch)}`);
	await expect(settings.choice('Language', choice)).toHaveAttribute('aria-checked', 'true');
	expect(await sameWindow(page), 'it applied without a reload').toBe(true);
});

Then('Settings is in English', async ({ page }) => {
	const settings = new SettingsPage(page);
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await expect(page.getByRole('heading', { level: 1, name: m.settings() })).toBeVisible();
	await expect(settings.keyGroup).toBeVisible();
	expect(await sameWindow(page)).toBe(true);
});

// REQ-444-2, REQ-444-3

const PHONE = { width: 390, height: 844 };

Given("I'm on Settings on a phone", async ({ page }) => {
	await page.setViewportSize(PHONE);
	await new SettingsPage(page).goto();
});

Given("I'm on Settings in Swedish on a phone", async ({ page, ctx }) => {
	await page.setViewportSize(PHONE);
	await new SettingsPage(page).goto();
	await choose(page, ctx, 'Language', 'Svenska');
	await expect(page.locator('html')).toHaveAttribute('lang', 'sv-se');
});

Then('Settings is in Swedish', async ({ page }) => {
	const settings = new SettingsPage(page, 'sv-se');
	await expect(page.locator('html')).toHaveAttribute('lang', 'sv-se');
	await expect(page.getByRole('heading', { level: 1, name: settings.t(m.settings) })).toBeVisible();
	await expect(settings.keyGroup).toBeVisible();
});
