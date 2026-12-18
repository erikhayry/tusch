import { expect, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { ComposerPage, type ComicFields } from './composer/pages/composerPage';
import { SETTINGS_COOKIE } from '#lib/server/api/settings.ts';
import { SettingsPage } from './settings/pages/settingsPage';
import { WorkspacePage } from './workspace/pages/workspacePage';

export const ARTICLE = 'https://example.com/article';
const KEY = 'sk-e2e-key';
const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/**
 * Saves a key and chooses the models in Settings, as a user must before making a comic,
 * unless this browser has done so already. A key saved without models gets them on the page.
 */
export async function setUpAi(page: Page, locale: Locale = 'en') {
	const saved = new Set((await page.context().cookies()).map(({ name }) => name));
	if (
		[SETTINGS_COOKIE.key, SETTINGS_COOKIE.textModel, SETTINGS_COOKIE.imageModel].every((name) =>
			saved.has(name),
		)
	) {
		return;
	}
	const settings = new SettingsPage(page, locale);
	await settings.goto();
	if (saved.has(SETTINGS_COOKIE.key)) {
		await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1]);
		await expect(
			settings.modelsGroup.getByRole('status').filter({ hasText: settings.t(m.modelsSaved) }),
		).toBeVisible();
		return;
	}
	await settings.saveKey(KEY);
	await expect(settings.modelsDialog).toBeVisible();
	await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1], settings.modelsDialog);
	await expect(settings.modelsDialog).toHaveCount(0);
}

/** Fills in the composer and presses Create comic, without waiting for the result. */
export async function submitComic(page: Page, fields: ComicFields, locale: Locale = 'en') {
	const composer = new ComposerPage(page, locale);
	if (!(await composer.submit.isVisible())) {
		await composer.goto();
	}
	await composer.fill(fields);
	await composer.create();
}

/** Makes a comic through the UI, as a user does, and waits for its workspace to open. */
export async function createComic(
	page: Page,
	fields: ComicFields = { source: ARTICLE },
	locale: Locale = 'en',
) {
	await setUpAi(page, locale);
	await new ComposerPage(page, locale).goto();
	await submitComic(page, fields, locale);
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	await expect(new WorkspacePage(page, locale).title).toBeVisible();
	return page.url();
}
