// New comic dresses for the chosen style (#822).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { STYLES } from '#lib/components/comic-styles/comic-styles.ts';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { tabTo } from '../../keyboard';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { ComposerPage } from '../pages/composerPage';

/** A style's pack is named as the style is stored. */
export const packOf = (style: string) => {
	const found = Object.entries(STYLES).find(([, { name }]) => name() === style);
	if (!found) {
		throw new Error(`No style "${style}"`);
	}
	return found[0];
};

/** The pack the dialog wears, or null in the neutral look. */
const worn = (page: Page) =>
	new ComposerPage(page).dialog.evaluate(
		(dialog) => dialog.closest('[data-pack]')?.getAttribute('data-pack') ?? null,
	);

const fontOf = (page: Page, name: string, role: 'heading' | 'button') =>
	new ComposerPage(page).dialog
		.getByRole(role, { name, exact: true })
		.evaluate((el) => getComputedStyle(el).fontFamily);

async function expectLook(page: Page, style: string) {
	await expect.poll(() => worn(page)).toBe(packOf(style));
	// Noir is dark whatever the appearance setting is; the others are light.
	const scheme = await new ComposerPage(page).dialog.evaluate(
		(dialog) => getComputedStyle(dialog).colorScheme,
	);
	expect(scheme).toBe(style === m.styleNoir() ? 'dark' : 'light');
}

async function expectNeutral(page: Page) {
	const composer = new ComposerPage(page);
	await expect.poll(() => worn(page)).toBeNull();
	expect(await fontOf(page, m.newComic(), 'heading')).toContain('Inter');
	await expect(composer.dialog.locator('img[src="/blot.svg"]')).toHaveCount(0);
}

// REQ-822-1

Then(
	'"New comic" and "Create comic" are written in {string}, and the dialog wears the {string} look',
	async ({ page }, font: string, style: string) => {
		await expectLook(page, style);
		for (const [name, role] of [
			[m.newComic(), 'heading'],
			[m.createComicSubmit(), 'button'],
		] as const) {
			expect(await fontOf(page, name, role)).toMatch(new RegExp(`^"?${font}"?,`));
		}
		// The font is bundled, and arrives once the look is worn.
		await expect
			.poll(() => page.evaluate((family) => document.fonts.check(`16px "${family}"`), font))
			.toBe(true);
	},
);

// REQ-822-2, REQ-822-7

Then('the dialog has the neutral look, with nobody peeking over its edge', async ({ page }) => {
	await expectNeutral(page);
});

// REQ-822-3

Then("Blot peeks over the top bar's edge and says {string}", async ({ page }, line: string) => {
	const { dialog } = new ComposerPage(page);
	await expect(dialog.locator('img[src="/blot.svg"]')).toBeVisible();
	await expect(dialog.getByText(line, { exact: true })).toBeVisible();
});

Then('a screen reader hears neither Blot nor the line', async ({ page }) => {
	const { dialog } = new ComposerPage(page);
	const blot = dialog.locator('img[src="/blot.svg"]');
	await expect(blot).toHaveAttribute('alt', '');
	expect(await blot.evaluate((img) => img.closest('[aria-hidden="true"]') !== null)).toBe(true);
	const line = dialog.getByText(m.packLineNoir(), { exact: true });
	expect(await line.evaluate((el) => el.closest('[aria-hidden="true"]') !== null)).toBe(true);
});

Then('in Swedish Blot says {string}', async ({ page }, line: string) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.choose('Language', 'Svenska');
	const composer = new ComposerPage(page, 'sv-se');
	await composer.goto();
	await composer.chooseStyle(m.styleNoir({}, { locale: 'sv-se' }));
	await expect(composer.dialog.getByText(line, { exact: true })).toBeVisible();
});

// REQ-822-4

Given(
	'I typed {string} in "Source" on the "Create New Comic" page',
	async ({ page }, text: string) => {
		await setUpAi(page);
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.enter(composer.source, text);
	},
);

When('I move to the {string} style and press the right arrow', async ({ page }, style: string) => {
	const composer = new ComposerPage(page);
	await composer.chooseStyle(style);
	await tabTo(page, composer.styleGroup.getByRole('radio', { name: style }));
	await page.keyboard.press('ArrowRight');
});

Then('the dialog wears the {string} look', async ({ page }, style: string) => {
	await expectLook(page, style);
});

Then(
	'focus is on the {string} style, and "Source" still holds {string}',
	async ({ page }, style: string, text: string) => {
		const composer = new ComposerPage(page);
		await expect(composer.styleGroup.getByRole('radio', { name: style })).toBeFocused();
		await expect(composer.source).toHaveValue(text);
	},
);

// REQ-822-5

Then(
	'the dialog wears the {string} look, and nothing sweeps across it',
	async ({ page }, style: string) => {
		await expectLook(page, style);
		const duration = await new ComposerPage(page).dialog.evaluate(
			(dialog) => getComputedStyle(dialog, '::after').animationDuration,
		);
		expect(Number.parseFloat(duration)).toBe(0);
	},
);

// REQ-822-7

When('I switch the dialog to "Kids comic"', async ({ page }) => {
	await new ComposerPage(page).chooseMode('kids');
});

Then('back on "Full comic" the dialog wears the {string} look', async ({ page }, style: string) => {
	await new ComposerPage(page).chooseMode('full');
	await expectLook(page, style);
});

// REQ-822-8

Then('the dialog has no accessibility violations', async ({ page }) => {
	const { violations } = await new AxeBuilder({ page }).analyze();
	expect(violations.map(({ id }) => id)).toEqual([]);
});
