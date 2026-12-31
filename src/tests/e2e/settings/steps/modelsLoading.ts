import { expect, type Page } from '@playwright/test';
import { MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { API_PATHS } from '../../requests';
import { Given, Then, When } from '../../bdd';
import { expectFocus, tabTo } from '../../keyboard';
import { SettingsPage } from '../pages/settingsPage';

/** A key the mock accepts. */
const KEY = 'sk-loading-key';

/** The mock lists one text model (`MOCK_MODELS`), so the open list holds one option. */
const TEXT_MODELS_AT_LEAST = 1;

Given(
	/^a saved key with (no models chosen|both models chosen), and its models take (\d+) seconds? to load$/,
	async ({ page }, saved: string, seconds: string) => {
		const settings = new SettingsPage(page);
		await settings.goto();
		await settings.saveKey(KEY);
		if (saved === 'both models chosen') {
			await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1], settings.modelsDialog);
			await expect(settings.modelsDialog).toHaveCount(0);
		} else {
			await settings.closeModelsDialog();
		}
		// Only now, so the setup above isn't slowed; the next visit to Settings waits.
		await page.route(
			(url) => url.pathname === API_PATHS.models,
			async (route) => {
				if (route.request().method() !== 'GET') {
					return route.fallback();
				}
				await new Promise((resolve) => setTimeout(resolve, Number(seconds) * 1000));
				await route.continue().catch(() => undefined);
			},
		);
	},
);

/** The open list holds every option, each wholly inside it and on screen. */
async function expectWholeList(page: Page) {
	const list = page.getByRole('listbox');
	await expect(list).toBeVisible();
	const options = list.getByRole('option');
	await expect.poll(() => options.count()).toBeGreaterThanOrEqual(TEXT_MODELS_AT_LEAST);
	// Measured after the popup has settled: it must have grown to hold every option.
	await expect
		.poll(async () => {
			const box = await list.boundingBox();
			const boxes = await options.evaluateAll((els) =>
				els.map((el) => el.getBoundingClientRect().toJSON()),
			);
			return (
				box !== null &&
				box.height > 0 &&
				boxes.every(
					(o) =>
						o.height > 0 &&
						o.top >= box.y - 1 &&
						o.bottom <= box.y + box.height + 1 &&
						o.top >= 0 &&
						o.bottom <= (page.viewportSize()?.height ?? Infinity),
				)
			);
		})
		.toBe(true);
}

/** A picker on Settings by the name a scenario gives it. */
const pickerNamed = (page: Page, name: string) =>
	new SettingsPage(page).modelsGroup.getByRole('combobox', { name, exact: true });

/** Whether a picker's button still says it waits. */
/** What a picker says while the models load. */
const LOADING = 'Loading models…';

const waiting = (text: string | null) => /Loading models/.test(text ?? '');

Then("both model pickers say {string} and don't open", async ({ page }, words: string) => {
	const settings = new SettingsPage(page);
	for (const kind of ['text', 'image'] as const) {
		const picker = settings.picker(kind);
		await expect(picker).toHaveText(words);
		await tabTo(page, picker);
		await page.keyboard.press('Enter');
		await expect(page.getByRole('listbox')).toHaveCount(0);
		await expectFocus(page, picker);
	}
});

Then(
	'when the models have loaded, {string} opens to the whole list with every model fully visible',
	async ({ page }, name: string) => {
		const picker = pickerNamed(page, name);
		await expect
			.poll(async () => waiting(await picker.textContent()), { timeout: 10_000 })
			.toBe(false);
		await tabTo(page, picker);
		await page.keyboard.press('Enter');
		await expectWholeList(page);
	},
);

When(
	'I move focus to {string} with the keyboard before they arrive',
	async ({ page }, name: string) => {
		// The Given's delay applies to the next visit to Settings, so this scenario's visit is here.
		await new SettingsPage(page).goto();
		const picker = pickerNamed(page, name);
		await expect(picker).toHaveText(LOADING);
		await tabTo(page, picker);
	},
);

Then(
	'focus is still on {string} when they have loaded, and Enter opens the list',
	async ({ page }, name: string) => {
		const picker = pickerNamed(page, name);
		await expect(picker).not.toHaveAttribute('aria-disabled', 'true', { timeout: 10_000 });
		await expectFocus(page, picker);
		await expect.poll(async () => waiting(await picker.textContent())).toBe(false);
		await page.keyboard.press('Enter');
		await expectWholeList(page);
	},
);
