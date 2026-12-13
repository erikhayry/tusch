import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import {
	downloadComic,
	openOffline,
} from '../../../routes/(local)/comic/[id]/view/test/utils/downloadedComic';
import { ViewPage } from '../../../routes/(local)/comic/[id]/view/test/utils/viewPage';
import {
	chooseTheme,
	expectDark,
	expectThemeMenuClosed,
	isDark,
	isDarkColours,
	openThemeMenu,
	themeButton,
	themeChoice,
	type Theme,
} from '../theme';

const THEMES: Record<string, Theme> = {
	[m.themeSystem()]: 'system',
	[m.themeLight()]: 'light',
	[m.themeDark()]: 'dark',
};

function themeNamed(name: string): Theme {
	const theme = THEMES[name];
	if (!theme) {
		throw new Error(`Unknown theme "${name}"`);
	}
	return theme;
}

/** A scenario that starts with a choice has no page yet: the header, and so the menu, is on any page. */
async function ensureOpen(page: Page) {
	if (page.url() === 'about:blank') {
		await gotoHydrated(page, '/');
	}
}

async function choose(page: Page, name: string) {
	await ensureOpen(page);
	await chooseTheme(page, themeNamed(name));
}

Given('I have never chosen a theme', async () => {
	// Every scenario starts from fresh storage.
});

Given('my system asks for a light colour scheme', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
});

Given('my system asks for a dark colour scheme', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
});

Given('I chose {string} from the "Theme" menu', async ({ page }, name: string) => {
	await choose(page, name);
});

When('I choose {string} from the "Theme" menu', async ({ page }, name: string) => {
	await choose(page, name);
});

When('I choose {string} from the "Theme" menu in the header', async ({ page }, name: string) => {
	await choose(page, name);
});

When(
	'I open my library, the comic page and the reader with a light and then a dark colour scheme on my system',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		ctx.schemes = [];
		for (const path of ['/', `/comic/${comic.id}`, `/comic/${comic.id}/view`]) {
			await page.emulateMedia({ colorScheme: 'light' });
			await gotoHydrated(page, path);
			await expectDark(page, false).catch(() => undefined);
			const light = await isDark(page);
			// The same document, no reload: only the system's scheme changes.
			await page.emulateMedia({ colorScheme: 'dark' });
			await expectDark(page, true).catch(() => undefined);
			ctx.schemes.push({ light, dark: await isDark(page) });
		}
	},
);

When('I come back to the settings page later', async ({ page }) => {
	// Samples the page before its first paint (each animation frame callback runs before a paint).
	await page.addInitScript(() => {
		const samples: string[] = [];
		Object.assign(window, { __paintSamples: samples });
		const sample = () => {
			const style = getComputedStyle(document.documentElement);
			samples.push(`${style.backgroundColor}|${style.color}`);
		};
		requestAnimationFrame(sample);
		document.addEventListener('DOMContentLoaded', sample);
	});
	await gotoHydrated(page, '/settings');
});

When('I read it', async ({ page, ctx }) => {
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

When(
	'I read it and choose {string} from the "Theme" menu in its header',
	async ({ page, ctx }, name: string) => {
		await new ViewPage(page, comicFrom(ctx).id).goto();
		await chooseTheme(page, themeNamed(name));
	},
);

When(
	'I download it and open the file with a light, then a dark colour scheme on my system',
	async ({ page, browser, ctx }) => {
		const view = await new ViewPage(page, comicFrom(ctx).id).goto();
		const { html } = await downloadComic(view);
		ctx.schemes = [];
		const files = [];
		for (const scheme of ['light', 'dark'] as const) {
			files.push(await openOffline(browser, html, undefined, scheme));
		}
		const [light, dark] = files;
		ctx.schemes.push({ light: await isDark(light), dark: await isDark(dark) });
		ctx.hasThemeMenu = (await themeButton(light).count()) + (await themeButton(dark).count()) > 0;
		await Promise.all(files.map((file) => file.context().close()));
	},
);

When('I open the "Theme" menu with the keyboard', async ({ page, ctx }) => {
	ctx.darkBefore = await isDark(page);
	await openThemeMenu(page);
});

When('I press Escape', async ({ page }) => {
	await page.keyboard.press('Escape');
});

Then('each page is light, then dark, without a reload', async ({ ctx }) => {
	expect(ctx.schemes).toHaveLength(3);
	expect(ctx.schemes).toEqual([
		{ light: false, dark: true },
		{ light: false, dark: true },
		{ light: false, dark: true },
	]);
});

Then('the "Theme" menu shows {string} chosen', async ({ page }, name: string) => {
	await openThemeMenu(page);
	await expect(themeChoice(page, themeNamed(name))).toBeChecked();
	await page.keyboard.press('Escape');
});

Then('the page turns dark right away', async ({ page }) => {
	await expectDark(page, true);
});

Then('the page is light', async ({ page }) => {
	await expectDark(page, false);
});

Then('the page is light again', async ({ page }) => {
	await expectDark(page, false);
});

Then('the reader is light', async ({ page }) => {
	await expectDark(page, false);
});

Then('the reader turns dark right away', async ({ page }) => {
	await expectDark(page, true);
});

Then('the menu closes and the "Theme" button has focus', async ({ page }) => {
	await expectThemeMenuClosed(page);
});

Then('the comic page is dark when I go back to editing', async ({ page, ctx }) => {
	const view = new ViewPage(page, comicFrom(ctx).id);
	await view.headerBackLink.focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(new RegExp(`/comic/${comicFrom(ctx).id}$`));
	await expectDark(page, true);
});

Then('it is dark from the first paint, never light first', async ({ page }) => {
	const samples = await page.evaluate(
		() => (window as unknown as { __paintSamples: string[] }).__paintSamples,
	);
	expect(samples.length).toBeGreaterThan(0);
	for (const sample of samples) {
		const [background, text] = sample.split('|');
		expect(isDarkColours(background, text)).toBe(true);
	}
});

Then('the file is light, then dark', async ({ ctx }) => {
	expect(ctx.schemes).toEqual([{ light: false, dark: true }]);
});

Then('it has no "Theme" menu', async ({ ctx }) => {
	expect(ctx.hasThemeMenu).toBe(false);
});

Then(
	'I hear three choices {string}, {string} and {string}, with the current one chosen',
	async ({ page }, first: string, second: string, third: string) => {
		const choices = page.getByRole('menuitemradio');
		await expect(choices).toHaveCount(3);
		for (const [index, name] of [first, second, third].entries()) {
			await expect(choices.nth(index)).toHaveAccessibleName(name);
		}
		await expect(themeChoice(page, 'system')).toBeChecked();
	},
);

Then(
	'the menu closes, the theme is unchanged and the "Theme" button has focus',
	async ({ page, ctx }) => {
		await expectThemeMenuClosed(page);
		expect(await isDark(page)).toBe(ctx.darkBefore);
	},
);
