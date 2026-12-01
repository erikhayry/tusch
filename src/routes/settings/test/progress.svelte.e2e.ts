import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { holdRequest } from '../../../tests/e2e/holdRequest';
import { CreatePage } from './utils/createPage';

const SAVE_KEY_REQUEST = /\?\/byok/;

/** The live region that announces the action; the ticking seconds must stay out of it. */
const announcement = (page: Page, text: string) =>
	page.getByRole('status').filter({ hasText: text });

async function startSaving(page: Page) {
	await page.clock.install();
	const settings = await new CreatePage(page).goto();
	const release = await holdRequest(page, SAVE_KEY_REQUEST);
	await settings.submit();
	return release;
}

test('the loader names the running action', { tag: ['@REQ-041'] }, async ({ page }) => {
	const release = await startSaving(page);

	await expect(page.getByText(m.loadingValidateKey())).toBeVisible();
	await expect(page.getByText(m.loading(), { exact: true })).toBeHidden();
	const bar = page.getByRole('progressbar');
	await expect(bar).not.toHaveAttribute('value');
	await expect(bar).toHaveAccessibleName(m.loadingValidateKey());

	release();
});

test(
	'the loader shows the seconds elapsed and clears after success',
	{ tag: ['@REQ-042'] },
	async ({ page }) => {
		const release = await startSaving(page);
		await page.clock.runFor(12_000);
		await expect(page.getByText(m.elapsedSeconds({ seconds: 12 }), { exact: true })).toBeVisible();

		release();

		await expect(page.getByRole('progressbar')).toBeHidden();
		await expect(page.getByText(/^\d+ s$/)).toHaveCount(0);
	},
);

test(
	'the live region announces the label, not the seconds, then done',
	{ tag: ['@REQ-043'] },
	async ({ page }) => {
		const release = await startSaving(page);
		const running = announcement(page, m.loadingValidateKey());
		await expect(running).toHaveCount(1);
		await page.clock.runFor(5_000);
		await expect(page.getByText(m.elapsedSeconds({ seconds: 5 }), { exact: true })).toBeVisible();
		await expect(running).not.toContainText(/\d+ s/);

		release();

		await expect(announcement(page, m.done())).toHaveCount(1);
	},
);
