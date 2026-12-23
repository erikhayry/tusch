// The editor dresses for the comic's style (#827).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { packOf } from '../../composer/steps/styleCostumes';
import { ARTICLE, createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { openFromHeader } from '../../settings/steps/dialog';
import { canvas, canvasPanel } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';

/** What the editor wears: the pack on the canvas's way up, and how the canvas is drawn. */
const look = (page: Page) =>
	canvas(page).evaluate((element) => {
		const style = getComputedStyle(element);
		const dressed = element.closest('[data-pack]');
		return {
			pack: dressed?.getAttribute('data-pack') ?? null,
			textured: style.backgroundImage !== 'none',
			scheme: style.colorScheme,
			accent: dressed ? getComputedStyle(dressed).getPropertyValue('--accent') : null,
			appAccent: getComputedStyle(document.documentElement).getPropertyValue('--accent'),
		};
	});

const fontOf = (page: Page) =>
	new WorkspacePage(page).title.evaluate((title) => getComputedStyle(title).fontFamily);

const startsWith = (font: string) => new RegExp(`^"?${font}"?,`);

async function expectNeutral(page: Page) {
	await expect(new WorkspacePage(page).title).toBeVisible();
	await expect.poll(() => look(page)).toMatchObject({ pack: null, textured: false });
	await expect(page.locator('[data-pack]')).toHaveCount(0);
}

Given(
	/^I open a comic made in the "([^"]*)" style on a (1280|390) px wide screen$/,
	async ({ page, ctx }, style: string, width: string) => {
		await page.setViewportSize({ width: Number(width), height: 900 });
		ctx.comicUrl = await createComic(
			page,
			style === m.styleCustomName()
				? { source: ARTICLE, customStyle: 'Bold woodcut prints in two colours' }
				: { source: ARTICLE, style },
		);
	},
);

// REQ-827-1

Then(
	'the canvas, the accent and the headings wear the {string} look, with the title in {string}',
	async ({ page }, style: string, font: string) => {
		await expect.poll(() => look(page)).toMatchObject({ pack: packOf(style), textured: true });
		const worn = await look(page);
		expect(worn.accent).not.toBe(worn.appAccent);
		// Noir's canvas is dark whatever the appearance setting is; the others are light.
		expect(worn.scheme).toBe(style === m.styleNoir() ? 'dark' : 'light');
		expect(await fontOf(page)).toMatch(startsWith(font));
		// The font is bundled, and arrives once the look is worn.
		await expect
			.poll(() => page.evaluate((family) => document.fonts.check(`16px "${family}"`), font))
			.toBe(true);
	},
);

// REQ-827-2, REQ-827-4

Then('the editor has the neutral look', async ({ page }) => {
	await expectNeutral(page);
});

// REQ-827-3

Then('the canvas is dark and the side panels are light', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect.poll(() => look(page)).toMatchObject({ scheme: 'dark' });
	for (const panel of [workspace.storyboard, workspace.inspector]) {
		expect(await panel.evaluate((element) => getComputedStyle(element).colorScheme)).toBe('light');
	}
});

Then("its buttons and the title field are in the app's own font", async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await tabTo(page, workspace.cover);
	await activate(page, workspace.cover);
	await expect(workspace.titleField).toBeVisible();
	const fonts = await page
		.getByRole('main')
		.locator('button, input, textarea')
		.evaluateAll((controls) => controls.map((control) => getComputedStyle(control).fontFamily));
	expect(fonts.length).toBeGreaterThan(3);
	// Inter, or the mono face a count is set in: never the pack's heading font.
	expect(fonts.filter((font) => font.includes('Special Elite'))).toEqual([]);
});

// REQ-827-4

When('I open Settings from the editor and switch off {string}', async ({ page }, name: string) => {
	await openFromHeader(page);
	const settings = page.getByRole('dialog', { name: m.settings() });
	const toggle = settings.getByRole('switch', { name, exact: true });
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(toggle).toHaveAccessibleDescription(m.styleLookHint());
	await activate(page, toggle, 'Space');
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	// At once, under the open dialog.
	await expect.poll(() => look(page)).toMatchObject({ pack: null });
	await activate(page, settings.getByRole('button', { name: m.close(), exact: true }));
	await expect(settings).toHaveCount(0);
});

// REQ-827-6

Then(
	'the editor has no accessibility violations, with a panel selected and with focus on it',
	async ({ page }) => {
		await tabTo(page, canvasPanel(page, 1));
		await activate(page, canvasPanel(page, 1));
		await expect(canvasPanel(page, 1)).toHaveAttribute('aria-current', 'true');
		const { violations } = await new AxeBuilder({ page }).analyze();
		expect(violations.map(({ id }) => id)).toEqual([]);
	},
);

// REQ-827-7

When('I read it from the editor', async ({ page, ctx }) => {
	await gotoHydrated(page, `${ctx.comicUrl!}/read`);
});

Then('the Reader has the neutral look', async ({ page }) => {
	await expect(page.getByRole('main')).toBeVisible();
	await expect(page).toHaveURL(/\/read$/);
	await expect(page.locator('[data-pack]')).toHaveCount(0);
});

// REQ-827-8

Then(
	'the title is in {string} and the page behind the comic is plain',
	async ({ page }, font: string) => {
		await expect.poll(() => fontOf(page)).toMatch(startsWith(font));
		expect(await look(page)).toMatchObject({ pack: 'pop-art', textured: false });
	},
);

// REQ-827-9

Then('it has the switch {string}, turned on', async ({ page }, name: string) => {
	await expect(page.getByRole('dialog').getByRole('switch', { name, exact: true })).toHaveAttribute(
		'aria-checked',
		'true',
	);
});
