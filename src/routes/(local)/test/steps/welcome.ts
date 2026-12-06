import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { expect } from '@playwright/test';
import { Given, Then } from '../../../../tests/e2e/bdd';
import { KEY_COPY } from '../../../../tests/e2e/keyCopy';
import { LandingPage } from '../utils/landingPage';

Given('I saved my OpenAI key', async ({ context }) => {
	await context.addCookies([
		{ name: KEY_COOKIE_NAME, value: 'mock key', url: 'http://localhost:4173', httpOnly: true },
	]);
});

Then('I see a welcome section with a key form above my comics', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.welcomeHeading).toBeVisible();
	await expect(landingPage.welcome.getByText(KEY_COPY.welcomeSentence)).toBeVisible();
	await expect(landingPage.keyInput).toBeVisible();
	await expect(landingPage.saveKeyButton).toBeVisible();

	const welcomeBox = await landingPage.welcomeHeading.boundingBox();
	const comicsBox = await landingPage.comicsHeading.boundingBox();
	expect(welcomeBox?.y).toBeLessThan(comicsBox?.y ?? 0);
});

Then('I see no welcome section', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.comicsHeading).toBeVisible();
	await expect(landingPage.welcomeHeading).toHaveCount(0);
	await expect(landingPage.keyInput).toHaveCount(0);
});
