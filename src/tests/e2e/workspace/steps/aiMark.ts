// The mark on every button that uses the AI (#1027).
import { expect, type Locator } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { ComposerPage } from '../../composer/pages/composerPage';
import { setUpAi } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { stored } from '../../panelImages';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { WorkspacePage } from '../pages/workspacePage';
import { inBar } from '../toolbar';

/** The sparkle's colour, or null when the button has none. */
const sparkle = (button: Locator) =>
	button.evaluate((el) => {
		const icon = el.querySelector('svg');
		return icon === null ? null : getComputedStyle(icon).color;
	});

/** A sparkle and a border in a colour that isn't the text's, and "Uses AI" after its name. */
async function expectMarked(button: Locator, description: string | RegExp = m.usesAi()) {
	await expect(button).toBeVisible();
	await expect(button).toHaveAccessibleDescription(description);
	const text = await button.evaluate((el) => getComputedStyle(el).color);
	const colour = await sparkle(button);
	expect(colour).not.toBeNull();
	expect(colour).not.toBe(text);
}

async function expectUnmarked(button: Locator) {
	await expect(button).toBeVisible();
	await expect(button).not.toHaveAccessibleDescription(new RegExp(m.usesAi()));
	expect(await sparkle(button)).toBeNull();
}

Then('"Draw" and "Suggest" are marked as using the AI', async ({ page }) => {
	await expectMarked(inBar(page, m.draw()));
	await expectMarked(new WorkspacePage(page).generate);
	await expectMarked(
		page.getByRole('button', { name: m.suggestForCaption({ number: 1 }), exact: true }),
	);
});

Then('"Upload" and the bottom bar\'s "Add panel" are not', async ({ page }) => {
	await expectUnmarked(new WorkspacePage(page).upload);
	await expectUnmarked(inBar(page, m.addPanel()));
});

Given('I have saved a key and models', async ({ page }) => {
	await setUpAi(page);
});

When('I open New comic', async ({ page }) => {
	await new ComposerPage(page).goto();
});

Then('"Create comic" is marked as using the AI', async ({ page }) => {
	const composer = new ComposerPage(page);
	// Nothing to make a comic from yet: it says what is missing first, and has no colour.
	await expect(composer.submit).toHaveAccessibleDescription(`${m.missingSource()} ${m.usesAi()}`);
	await composer.fill({ source: 'https://example.com/article' });
	await expectMarked(composer.submit);
});

Then('for "Write it yourself" it is not', async ({ page }) => {
	const composer = new ComposerPage(page);
	await composer.fill({ mode: 'written', title: 'The Lost Map' });
	await expectUnmarked(composer.submit);
});

Then('"Draw" says what the AI will draw, and that it uses the AI', async ({ page }) => {
	const { approve } = new WorkspacePage(page);
	await expectMarked(approve, new RegExp(`^${m.drawPlan()} .* ${m.usesAi()}$`));
});

When('I read its first panel in Swedish', async ({ page, ctx }) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.choose('Language', 'Svenska');
	ctx.locale = 'sv-se';
	const comic = await stored(page, ctx);
	await gotoHydrated(page, `/comic/${comic.id}/panel/${comic.panels[0]!.id}`);
});

Then('"Rita" is described as "Använder AI"', async ({ page, ctx }) => {
	await expectMarked(new WorkspacePage(page, ctx.locale).generate, 'Använder AI');
});
