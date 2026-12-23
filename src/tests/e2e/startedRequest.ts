// Starts a request on the composer or Settings, held or failed as planned, and finds its card.
import type { Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { activityCard } from './activityCard';
import type { Ctx } from './bdd';
import { setUpAi } from './createdComic';
import { ComposerPage } from './composer/pages/composerPage';
import { activate, typeInto } from './keyboard';
import { control, type Plan } from './requests';
import { SettingsPage } from './settings/pages/settingsPage';

export const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/** Fills in the composer and presses Create comic, the request held or failed as planned. */
export async function startComic(
	page: Page,
	ctx: Ctx,
	source: string,
	plan: Plan,
	locale: Locale = 'en',
) {
	await setUpAi(page);
	ctx.requests = await control(page, 'comic', plan);
	ctx.card = 'comic';
	ctx.typed = source;
	if (locale !== 'en') {
		const settings = new SettingsPage(page);
		await settings.goto();
		await settings.choose('Language', 'Svenska');
	}
	const composer = new ComposerPage(page, locale);
	await composer.goto();
	await composer.fill({ source });
	await composer.create();
}

/** Types a key on Settings and presses Save key, the check held or failed as planned. */
export async function startKeyCheck(page: Page, ctx: Ctx, key: string, plan: Plan) {
	ctx.requests = await control(page, 'key', plan);
	ctx.card = 'key';
	ctx.typed = key;
	const settings = new SettingsPage(page);
	await settings.goto();
	await typeInto(page, settings.keyInput, key);
	await activate(page, settings.saveKeyButton);
}

/** Picks the models on Settings and presses Save models, the save held or failed as planned. */
export async function startModelsSave(page: Page, ctx: Ctx, plan: Plan, presses = 1) {
	ctx.requests = await control(page, 'models', plan);
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1]);
	// chooseModels pressed it once; a quick second press while it saves.
	for (let press = 1; press < presses; press++) {
		await page.keyboard.press('Enter');
	}
}

export const card = (page: Page, ctx: Ctx, state: 'running' | 'failed') =>
	activityCard(page, ctx.card ?? 'comic', state);

/** The card's whole alert as one line: what failed, why and what to do. */
export const alertText = async (page: Page, ctx: Ctx) =>
	((await card(page, ctx, 'failed').getByRole('alert').innerText()) ?? '').replace(/\s+/g, ' ');

// REQ-447, REQ-449

/** How "… and it fails" and "… and it fails the first time" plan the request. */
export const failurePlan = (firstOnly: string | undefined): Plan =>
	firstOnly ? { failFirst: 1, hold: true } : { failFirst: Number.MAX_SAFE_INTEGER };

/** The text in the first quotes of a step's phrase, if any. */
export const quoted = (phrase: string) => /"([^"]*)"/.exec(phrase)?.[1];
